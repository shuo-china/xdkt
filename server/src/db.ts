import mysql, { Pool, PoolConnection } from 'mysql2/promise';
import { serverConfig } from './config';

let poolInstance: Pool | null = null;

export function getPool(): Pool {
    if (!poolInstance) {
        const connectionLimit = Math.max(8, Number(process.env.DB_CONNECTION_LIMIT || 32));
        const queueLimit = Math.max(0, Number(process.env.DB_QUEUE_LIMIT || 200));
        poolInstance = mysql.createPool({
            host: serverConfig.db.host,
            port: serverConfig.db.port,
            user: serverConfig.db.user,
            password: serverConfig.db.password,
            database: serverConfig.db.database,
            charset: 'utf8mb4',
            connectionLimit,
            queueLimit,
            waitForConnections: true,
            enableKeepAlive: true,
            keepAliveInitialDelay: 10_000,
            connectTimeout: 10_000,
            supportBigNumbers: true,
            bigNumberStrings: false,
        });
    }
    return poolInstance;
}

export const transactionHealth={waiting:0,sampleMs:0,retries:0,at:0};
// A deadlock victim or an explicit lock wait timeout is safe to retry only after rollback.
// Never retry transport or COMMIT errors here. The command receipt resolves ambiguous commits.
export async function withRetryableTransaction<T>(run:(conn:PoolConnection)=>Promise<T>){
    for(let retry=0;;retry++){
        try{return await withTransaction(run,true);}
        catch(error){
            const code=(error as {code?:string}).code;
            if(retry>=3||(code!=='ER_LOCK_DEADLOCK'&&code!=='ER_LOCK_WAIT_TIMEOUT'))throw error;
            transactionHealth.retries++;
            await new Promise(resolve=>setTimeout(resolve,8*2**retry+Math.random()*12));
        }
    }
}
const commits = new WeakMap<PoolConnection, Array<() => void>>();
export function afterCommit(conn: PoolConnection, fn: () => void) {
    commits.get(conn)?.push(fn);
}
export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>, readCommitted=false): Promise<T> {
    const start=Date.now();
    transactionHealth.waiting++;
    let conn:PoolConnection;
    try{conn=await getPool().getConnection();}
    finally{
        transactionHealth.waiting--;
        transactionHealth.at=Date.now();
        transactionHealth.sampleMs=transactionHealth.sampleMs*.85+.15*(transactionHealth.at-start);
    }
    try {
        commits.set(conn, []);
        // Scope this to the next transaction only. Never change a pooled session's defaults.
        if(readCommitted)await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
        await conn.beginTransaction();
        const result = await fn(conn);
        await conn.commit();
        for (const fn of commits.get(conn) ?? []) fn();
        return result;
    } catch (error) {
        try {
            await conn.rollback();
        } catch {
            // Ignore rollback secondary errors.
        }
        throw error;
    } finally {
        commits.delete(conn);
        conn.release();
    }
}

export async function closePool(): Promise<void> {
    if (poolInstance) {
        const p = poolInstance;
        poolInstance = null;
        await p.end();
    }
}

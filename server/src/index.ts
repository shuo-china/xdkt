import { createServerApp } from './app';
import { serverConfig } from './config';
import { closePool } from './db';

async function main(): Promise<void> {
    const app = await createServerApp({ logger: true });
    let shuttingDown = false;
    let exitCode = 0;
    const shutdown = async (signal: string, fatal = false) => {
        if (fatal) exitCode = 1;
        if (shuttingDown) return;
        shuttingDown = true;
        app.log.info(`Received ${signal}, shutting down xdkt-game-server...`);
        const forceTimer = setTimeout(() => {
            app.log.error('Graceful shutdown timed out, forcing exit.');
            process.exit(1);
        }, 10_000);
        forceTimer.unref?.();
        try {
            try {
                await app.close();
            } finally {
                await closePool();
            }
        } catch (err) {
            exitCode = 1;
            app.log.error({ err }, 'Server shutdown failed');
        } finally {
            clearTimeout(forceTimer);
            process.exit(exitCode);
        }
    };
    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
    process.on('unhandledRejection', err => {
        app.log.error({ err }, 'Unhandled promise rejection');
    });
    process.on('uncaughtException', err => {
        app.log.fatal({ err }, 'Uncaught exception');
        void shutdown('uncaughtException', true);
    });

    await app.listen({ host: serverConfig.host, port: serverConfig.port });
    console.log(
        `xdkt-game-server listening on http://${serverConfig.host}:${serverConfig.port} (WS: ws://${serverConfig.host}:${serverConfig.port}/ws)`
    );
}

main().catch(async err => {
    console.error('Failed to start xdkt-game-server:', err);
    await closePool();
    process.exit(1);
});

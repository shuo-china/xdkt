import { RowDataPacket } from 'mysql2/promise';
import { getPool } from '../db';
import { serverConfig } from '../config';
import { compareSemver, parseSemver } from '../utils/semver';
import { RELEASE } from '../../../Project/assets/scripts/core/ProtocolV2';

export interface VersionPolicy {
    platform: string;
    latestVersion: string;
    minVersion: string;
    buildHash: string;
    updateTitle: string;
    updateContent: string;
    maintenanceStatus: number;
    maintenanceMsg: string;
    updateTime: number;
}

export type VersionCheckAction = 'ok' | 'soft_update' | 'force_update' | 'maintenance';

export interface VersionEvaluation {
    action: VersionCheckAction;
    clientVersion: string;
    latestVersion: string;
    minVersion: string;
    buildHash: string;
    title: string;
    message: string;
}

export const MIN_SUPPORTED_CLIENT_VERSION = RELEASE;
export const LATEST_CLIENT_VERSION = RELEASE;

const DEFAULT_POLICY: VersionPolicy = {
    platform: 'all',
    latestVersion: LATEST_CLIENT_VERSION,
    minVersion: MIN_SUPPORTED_CLIENT_VERSION,
    buildHash: '',
    updateTitle: '版本更新提示',
    updateContent: '游戏已更新版本，请重启游戏完成更新。',
    maintenanceStatus: 0,
    maintenanceMsg: '服务器正在维护升级，请稍后进入。',
    updateTime: 0,
};

type PolicyChangeListener = () => void;

class VersionService {
    private policies = new Map<string, VersionPolicy>();
    private fingerprint = '';
    private timer: ReturnType<typeof setInterval> | null = null;
    private listeners = new Set<PolicyChangeListener>();

    onPolicyChange(listener: PolicyChangeListener): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    async refresh(): Promise<boolean> {
        const [rows] = await getPool().query<RowDataPacket[]>(
            `SELECT \`platform\`, \`latest_version\`, \`min_version\`, \`build_hash\`,
                    \`update_title\`, \`update_content\`, \`maintenance_status\`, \`maintenance_msg\`, \`update_time\`
             FROM \`game_version\`
             WHERE \`status\` = 1`
        );
        const next = new Map<string, VersionPolicy>();
        for (const r of rows) {
            const rawLatest = String(r.latest_version || LATEST_CLIENT_VERSION);
            const rawMin = String(r.min_version || MIN_SUPPORTED_CLIENT_VERSION);
            const effectiveLatest =
                compareSemver(rawLatest, LATEST_CLIENT_VERSION) === -1
                    ? LATEST_CLIENT_VERSION
                    : rawLatest;
            const effectiveMin =
                compareSemver(rawMin, MIN_SUPPORTED_CLIENT_VERSION) === -1
                    ? MIN_SUPPORTED_CLIENT_VERSION
                    : rawMin;
            next.set(String(r.platform), {
                platform: String(r.platform),
                latestVersion: effectiveLatest,
                minVersion: effectiveMin,
                buildHash: String(r.build_hash || ''),
                updateTitle: String(r.update_title || DEFAULT_POLICY.updateTitle),
                updateContent: String(r.update_content || DEFAULT_POLICY.updateContent),
                maintenanceStatus: Number(r.maintenance_status) || 0,
                maintenanceMsg: String(r.maintenance_msg || DEFAULT_POLICY.maintenanceMsg),
                updateTime: Number(r.update_time) || 0,
            });
        }
        const serialized = JSON.stringify(
            Array.from(next.entries()).sort(([a], [b]) => a.localeCompare(b))
        );
        const changed = this.fingerprint !== '' && serialized !== this.fingerprint;
        this.policies = next;
        this.fingerprint = serialized;
        if (changed) {
            for (const fn of this.listeners) {
                try {
                    fn();
                } catch (err) {
                    console.error('Version listener error:', err);
                }
            }
        }
        return changed;
    }

    startPolling(): void {
        if (this.timer) return;
        this.timer = setInterval(() => {
            this.refresh().catch(err => console.error('Failed to poll game_version:', err));
        }, serverConfig.versionPollIntervalMs);
        this.timer.unref?.();
    }

    stopPolling(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }

    getPolicy(platform: string): VersionPolicy {
        const globalPolicy = this.policies.get('all') || DEFAULT_POLICY;
        const specific = this.policies.get(platform);
        if (!specific) return globalPolicy;
        // Global maintenance switch applies across all platforms if enabled on 'all'.
        if (globalPolicy.maintenanceStatus === 1 && specific.maintenanceStatus !== 1) {
            return {
                ...specific,
                maintenanceStatus: 1,
                maintenanceMsg: globalPolicy.maintenanceMsg || specific.maintenanceMsg,
            };
        }
        // Effective minVersion is the stricter of 'all' and platform-specific row.
        const stricterMin =
            compareSemver(globalPolicy.minVersion, specific.minVersion) === 1
                ? globalPolicy.minVersion
                : specific.minVersion;
        const newerLatest =
            compareSemver(globalPolicy.latestVersion, specific.latestVersion) === 1
                ? globalPolicy.latestVersion
                : specific.latestVersion;
        return {
            ...specific,
            minVersion: stricterMin,
            latestVersion: newerLatest,
        };
    }

    evaluate(platform: string, clientVersion: string | undefined | null): VersionEvaluation {
        const policy = this.getPolicy(platform || 'all');
        const normalizedClient = (clientVersion || '').trim();
        if (policy.maintenanceStatus === 1) {
            return {
                action: 'maintenance',
                clientVersion: normalizedClient,
                latestVersion: policy.latestVersion,
                minVersion: policy.minVersion,
                buildHash: policy.buildHash,
                title: '停服维护中',
                message: policy.maintenanceMsg,
            };
        }
        if (!parseSemver(normalizedClient)) {
            return {
                action: 'force_update',
                clientVersion: normalizedClient,
                latestVersion: policy.latestVersion,
                minVersion: policy.minVersion,
                buildHash: policy.buildHash,
                title: policy.updateTitle,
                message: '客户端版本标识缺失或过旧，请重新加载更新到最新版本。',
            };
        }
        const vsMin = compareSemver(normalizedClient, policy.minVersion);
        if (vsMin !== null && vsMin < 0) {
            return {
                action: 'force_update',
                clientVersion: normalizedClient,
                latestVersion: policy.latestVersion,
                minVersion: policy.minVersion,
                buildHash: policy.buildHash,
                title: policy.updateTitle,
                message: `${policy.updateContent}（当前 v${normalizedClient}，需升级至 v${policy.latestVersion}）`,
            };
        }
        const vsLatest = compareSemver(normalizedClient, policy.latestVersion);
        if (vsLatest !== null && vsLatest < 0) {
            return {
                action: 'soft_update',
                clientVersion: normalizedClient,
                latestVersion: policy.latestVersion,
                minVersion: policy.minVersion,
                buildHash: policy.buildHash,
                title: policy.updateTitle,
                message: `发现新版本 v${policy.latestVersion}，下次重新进入即可体验最新内容`,
            };
        }
        return {
            action: 'ok',
            clientVersion: normalizedClient,
            latestVersion: policy.latestVersion,
            minVersion: policy.minVersion,
            buildHash: policy.buildHash,
            title: '',
            message: '',
        };
    }
}

export const versionService = new VersionService();

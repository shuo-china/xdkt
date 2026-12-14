import type { PkNameColor } from './PkRules';

export interface TownPlayerSnapshot {
    slot?:number;
    userId: number;
    nickname: string;
    level: number;
    x: number;
    y: number;
    facing: 1 | -1;
    moving: boolean;
    outfitId: string;
    weaponId: string;
    pkPoints?: number;
    nameColor?: PkNameColor;
}

export interface TownEnterPayload {
    mapId: string;
    x: number;
    y: number;
    facing: 1 | -1;
    moving: boolean;
    outfitId: string;
    weaponId: string;
    level: number;
}

export interface TownMovePayload {
    x: number;
    y: number;
    facing: 1 | -1;
    moving: boolean;
    cseq?: number;
}

export interface TownStatePayload {
    outfitId: string;
    weaponId: string;
    level: number;
}

export type TownServerEvent =
    | {
          type: 'snapshot';
          mapId: string;
          self?: {
              x: number;
              y: number;
              adjusted?: boolean;
              pkPoints?: number;
              nameColor?: PkNameColor;
          };
          players: TownPlayerSnapshot[];
      }
    | { type: 'join'; mapId: string; player: TownPlayerSnapshot }
    | {
          type: 'move';
          mapId: string;
          userId: number;
          x: number;
          y: number;
          facing: 1 | -1;
          moving: boolean;
          seq: number;
      }
    | {
          type: 'position';
          mapId: string;
          x: number;
          y: number;
          seq: number;
          cseq?: number;
      }
    | {
          type: 'update';
          mapId: string;
          userId: number;
          nickname: string;
          level: number;
          outfitId: string;
          weaponId: string;
          pkPoints?: number;
          nameColor?: PkNameColor;
      }
    | { type: 'leave'; mapId: string; userId: number }
    | { type: 'disconnected' };

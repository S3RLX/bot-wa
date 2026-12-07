import { recordMessage } from './recordMessage.js';
import { autoRead } from './autoRead.js';
import { afk } from './afk.js';
import { leveling } from './leveling.js';
import { antiLink } from './antiLink.js';
import { workflows } from './workflows.js';
import { commandRouter } from './commandRouter.js';

/** Urutan eksekusi pipeline. Tambahkan middleware baru di sini. */
export const middlewares = [recordMessage, autoRead, afk, leveling, antiLink, workflows, commandRouter];

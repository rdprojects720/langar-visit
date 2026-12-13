import { col } from '../db.js';
import { HttpError, serAll } from '../util.js';
import { can, effectiveProgramme } from '../session.js';

const currentProgrammeId = async (user, centerId) => (await effectiveProgramme(user, centerId)).programme?.id || null;
const anyView = (u) => ['atta', 'parsada', 'kadhav', 'boiler', 'dispatch'].some((m) => can(u, m, 'view'));
const need = (req) => { if (!req.centerId) throw new HttpError(400, 'No center selected'); };

export const routes = [
  ['GET', '/kitchen/containers', async (req) => {
    need(req);
    const { user, centerId, query: q } = req;
    if (!anyView(user)) throw new HttpError(403, 'No access');
    const status = String(q.status || 'ready,at_plot').split(',');
    const f = { centerId, status: { $in: status } };
    if (q.current === '1') {
      const pid = await currentProgrammeId(user, centerId);
      if (!pid) return [];
      f.programmeId = pid;
    }
    const kinds = q.kind ? String(q.kind).split(',') : [];
    if (kinds.length) f.kind = { $in: kinds };
    if (q.plotId) f.plotId = q.plotId;
    return serAll(await col('containers').find(f).sort({ createdAt: 1 }).toArray());
  }],

  ['GET', '/kitchen/batches', async (req) => {
    need(req);
    const { user, centerId, query: q } = req;
    const status = String(q.status || 'cooking,done').split(',');
    const f = { centerId, status: { $in: status } };
    if (q.current === '1') {
      const pid = await currentProgrammeId(user, centerId);
      if (!pid) return [];
      f.programmeId = pid;
    }
    if (q.source) f.source = q.source;
    const l = serAll(await col('cookBatches').find(f).sort({ createdAt: 1 }).toArray());
    return l.filter((b) => can(user, b.source, 'view'));
  }],
];

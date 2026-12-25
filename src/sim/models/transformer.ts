import type { Transformer } from '../types';

/** Loading, copper + core losses and top-oil temperature (IEC 60076-7 style). */
export function stepTransformer(tx: Transformer, powerKW: number, kvar: number, ambient: number, energised: boolean, dtS: number, riseFactor = 1): Transformer {
  const kva = Math.hypot(powerKW, kvar);
  const loading = kva / tx.ratedKVA;
  const losses = energised ? tx.noLoadLossKW + tx.fullLoadLossKW * loading * loading : 0;
  const R = tx.fullLoadLossKW / tx.noLoadLossKW;
  const rise = riseFactor * 52 * Math.pow((1 + R * loading * loading) / (1 + R), 0.8);
  const target = ambient + (energised ? rise : 0);
  const oilTemp = tx.oilTemp + (target - tx.oilTemp) * (1 - Math.exp(-dtS / (150 * 60)));
  return {
    ...tx,
    powerKW: energised ? powerKW : 0,
    kvar: energised ? kvar : 0,
    loadingPct: energised ? loading * 100 : 0,
    lossesKW: losses,
    oilTemp,
    status: !energised ? 'offline' : loading > 1 ? 'fault' : 'online',
  };
}

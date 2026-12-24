import type {OverSummary} from '../../../shared/scoring-engine/analytics.ts';

export function tempo(overs: OverSummary[]) {
  let runs=0, balls=0, wickets=0, dots=0, fours=0, sixes=0, extras=0;
  for (const over of overs) {
    for (const d of over.deliveries) {
      runs+=d.runs;
      extras+=d.runs-d.batRuns;
      if(d.dismissal) wickets++;
      if(d.legal) {
        balls++;
        if(d.runs===0) dots++;
      }
      if(!d.dismissal&&d.batRuns===4) fours++;
      if(!d.dismissal&&d.batRuns===6) sixes++;
    }
  }
  const boundaries=fours*4+sixes*6;
  return {runs,balls,wickets,dots,fours,sixes,extras,other:runs-boundaries-extras,
    boundaryShare:runs?Math.round(boundaries*100/runs):null,
    dotShare:balls?Math.round(dots*100/balls):null};
}

import React from 'react';
import { countPersonalRecords, getAllPersonalRecords } from '@/lib/trainingLogic';
import Widget, { WidgetStat } from '@/components/progress/Widget';

export default function PRsWidget({ sessions, onClick, className }) {
  const count = countPersonalRecords(sessions);
  const recent = getAllPersonalRecords(sessions)[0];

  return (
    <Widget label="Records" onClick={onClick} className={className}>
      <div className="mt-auto">
        <WidgetStat value={count} sub={recent ? recent.name : 'None yet'} />
        {recent && <p className="mt-0.5 truncate text-[12px] font-semibold">{recent.record.label}</p>}
      </div>
    </Widget>
  );
}

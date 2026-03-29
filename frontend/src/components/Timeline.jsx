import React from 'react';

const STAGES = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'in-progress', label: 'In Review' },
  { key: 'resolved', label: 'Resolved' },
];

export default function Timeline({ status }) {
  const currentIndex = STAGES.findIndex(s => s.key === status);

  return (
    <div className="flex items-center gap-0 w-full my-4">
      {STAGES.map((stage, idx) => {
        const isCompleted = idx <= currentIndex;
        const isLast = idx === STAGES.length - 1;
        return (
          <React.Fragment key={stage.key}>
            <div className="flex flex-col items-center flex-shrink-0">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold border-2 ${
                  isCompleted
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-gray-300 text-gray-400'
                }`}
                aria-label={`${stage.label}: ${isCompleted ? 'completed' : 'pending'}`}
              >
                {isCompleted ? '✓' : idx + 1}
              </div>
              <span className={`text-xs mt-1 text-center ${isCompleted ? 'text-blue-600 font-semibold' : 'text-gray-400'}`}>
                {stage.label}
              </span>
            </div>
            {!isLast && (
              <div className={`flex-1 h-1 mx-1 ${idx < currentIndex ? 'bg-blue-600' : 'bg-gray-200'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

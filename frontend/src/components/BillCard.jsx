import React from 'react';

const UTILITY_ICONS = { electricity: '⚡', water: '💧', gas: '🔥' };
const UTILITY_COLORS = {
  electricity: 'bg-yellow-50 border-yellow-200',
  water: 'bg-blue-50 border-blue-200',
  gas: 'bg-orange-50 border-orange-200',
};

export default function BillCard({ utility, amount, dueDate, status }) {
  const icon = UTILITY_ICONS[utility] || '📄';
  const colorClass = UTILITY_COLORS[utility] || 'bg-gray-50 border-gray-200';
  const isPaid = status === 'paid';

  return (
    <div className={`rounded-xl border p-4 ${colorClass}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-2xl" aria-hidden="true">{icon}</span>
          <div>
            <p className="text-base font-semibold text-gray-800 capitalize">{utility}</p>
            <p className="text-sm text-gray-500">Due: {dueDate}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold text-gray-900">₹{amount}</p>
          <span className={`text-xs font-medium px-2 py-1 rounded-full ${isPaid ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
            {isPaid ? 'Paid' : 'Pending'}
          </span>
        </div>
      </div>
    </div>
  );
}

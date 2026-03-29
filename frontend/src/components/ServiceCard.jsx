import React from 'react';
import { Link } from 'react-router-dom';

const CATEGORY_COLORS = {
  Utility: 'bg-yellow-50 border-yellow-200 hover:bg-yellow-100',
  'Social Welfare': 'bg-green-50 border-green-200 hover:bg-green-100',
  Transport: 'bg-blue-50 border-blue-200 hover:bg-blue-100',
  Municipal: 'bg-purple-50 border-purple-200 hover:bg-purple-100',
  Commercial: 'bg-pink-50 border-pink-200 hover:bg-pink-100',
};

export default function ServiceCard({ serviceCode, name, icon, category, estimatedTime, transactionFee }) {
  const colorClass = CATEGORY_COLORS[category] || 'bg-gray-50 border-gray-200 hover:bg-gray-100';
  return (
    <Link
      to={`/services/${serviceCode}`}
      className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 min-h-[100px] transition-all text-center ${colorClass}`}
      aria-label={name}
    >
      <span className="text-3xl mb-2" aria-hidden="true">{icon}</span>
      <span className="text-sm font-semibold text-gray-800 leading-tight">{name}</span>
      <span className="text-xs text-gray-500 mt-1">{estimatedTime}</span>
      {transactionFee > 0 && <span className="text-xs text-gray-400">Fee: ₹{transactionFee}</span>}
    </Link>
  );
}

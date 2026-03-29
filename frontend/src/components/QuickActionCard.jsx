import React from 'react';
import { Link } from 'react-router-dom';

export default function QuickActionCard({ label, icon, to }) {
  return (
    <Link
      to={to}
      className="flex flex-col items-center justify-center bg-white rounded-xl shadow-md p-4 min-h-[88px] min-w-[88px] hover:bg-blue-50 transition-colors border border-gray-100 text-center"
      aria-label={label}
    >
      <span className="text-3xl mb-2" aria-hidden="true">{icon}</span>
      <span className="text-base font-semibold text-gray-800">{label}</span>
    </Link>
  );
}

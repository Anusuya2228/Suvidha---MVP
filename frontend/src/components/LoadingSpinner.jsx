import React from 'react';

export default function LoadingSpinner({ size = 'md' }) {
  const sizeClasses = {
    sm: 'w-5 h-5',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
  };
  return (
    <div className="flex items-center justify-center min-h-[44px] min-w-[44px]" role="status" aria-label="Loading">
      <div className={`${sizeClasses[size] || sizeClasses.md} border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin`} />
      <span className="sr-only">Loading...</span>
    </div>
  );
}

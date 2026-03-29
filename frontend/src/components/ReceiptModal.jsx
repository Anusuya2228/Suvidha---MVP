import React, { useEffect } from 'react';

export default function ReceiptModal({ receipt, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  if (!receipt) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label="Payment Receipt">
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm">
        <div className="text-center mb-4">
          <span className="text-4xl">✅</span>
          <h2 className="text-xl font-bold text-gray-900 mt-2">Payment Successful</h2>
        </div>
        <div className="space-y-3 text-base">
          {[
            ['Consumer No.', receipt.consumerNumber],
            ['Utility', receipt.utilityType],
            ['Amount Paid', `₹${receipt.amountPaid}`],
            ['Payment Date', new Date(receipt.paymentDate).toLocaleDateString()],
            ['Transaction ID', receipt.transactionId],
            ['Payment Method', receipt.paymentMethod],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between border-b border-gray-100 pb-2">
              <span className="text-gray-500">{label}</span>
              <span className="font-semibold text-gray-900 text-right ml-2">{value}</span>
            </div>
          ))}
        </div>
        <p className="text-sm text-gray-400 text-center mt-4">Redirecting to dashboard...</p>
        <button
          onClick={onClose}
          className="mt-4 w-full bg-blue-600 text-white py-3 rounded-xl text-base font-semibold min-h-[44px] hover:bg-blue-700 transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
}

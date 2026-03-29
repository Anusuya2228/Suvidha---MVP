import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getServices } from '../services/api';
import ServiceCard from '../components/ServiceCard';
import LoadingSpinner from '../components/LoadingSpinner';

const CATEGORY_ORDER = ['Utility', 'Social Welfare', 'Transport', 'Municipal', 'Commercial'];

export default function ServiceCatalog() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('All');

  useEffect(() => {
    getServices()
      .then(res => setCategories(res?.data?.categories || {}))
      .catch(() => setCategories({}))
      .finally(() => setLoading(false));
  }, []);

  const allServices = Object.entries(categories).flatMap(([cat, services]) =>
    services.map(s => ({ ...s, category: cat }))
  );

  const tabs = ['All', ...CATEGORY_ORDER.filter(c => categories[c])];

  const filtered = allServices.filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(search.toLowerCase());
    const matchesTab = activeTab === 'All' || s.category === activeTab;
    return matchesSearch && matchesTab;
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-blue-600 text-white px-4 py-4 flex items-center gap-3">
        <button onClick={() => navigate('/dashboard')} className="text-white text-xl min-h-[44px] min-w-[44px] flex items-center justify-center" aria-label="Back">←</button>
        <h1 className="text-xl font-bold">All Services</h1>
      </header>

      <div className="p-4 max-w-2xl mx-auto space-y-4">
        {/* Search */}
        <input
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search services..."
          className="w-full border-2 border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 min-h-[44px]"
        />

        {/* Category tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {tabs.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-shrink-0 px-4 py-2 rounded-full text-sm font-semibold min-h-[44px] transition-colors ${
                activeTab === tab ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingSpinner />
        ) : filtered.length === 0 ? (
          <p className="text-base text-gray-500 text-center py-8">No services found</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filtered.map(s => (
              <ServiceCard key={s.serviceCode} {...s} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

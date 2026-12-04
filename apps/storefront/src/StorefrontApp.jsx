import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../../packages/shared/api.js';
import StorefrontPage from './components/StorefrontPage.jsx';

export default function StorefrontApp() {
  const [products, setProducts] = useState([]);
  const [storeInfo, setStoreInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([apiRequest('/api/products'), apiRequest('/api/store')])
      .then(([prods, info]) => {
        setProducts(prods);
        setStoreInfo(info);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFBF5] text-sm font-semibold text-[#6B4F3A]">
        Preparing fresh pantry catalog...
      </div>
    );
  }

  return <StorefrontPage products={products} storeInfo={storeInfo} />;
}

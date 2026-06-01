import { useState, useEffect, useCallback } from 'react';
import { Listing, PaginatedListings } from '../types';

// Mock listings corresponding to the database seeds for offline demo sandbox
const MOCK_LISTINGS: Listing[] = [
  {
    id: 'e6a88ab4-3e9d-4c3e-8fbf-b1a9f1cb2f01',
    title: 'Sony A7 III Mirrorless Camera',
    price_cents: 149900,
    category: 'cameras',
    store: { id: 's1', name: 'ReGear Seattle Central', latitude: 47.6130, longitude: -122.3273 },
    status: 'active',
    created_at: new Date(Date.now() - 3600000).toISOString()
  },
  {
    id: 'e6a88ab4-3e9d-4c3e-8fbf-b1a9f1cb2f02',
    title: 'Fender Player Stratocaster Guitar',
    price_cents: 85000,
    category: 'instruments',
    store: { id: 's2', name: 'ReGear Austin South', latitude: 30.2452, longitude: -97.7797 },
    status: 'active',
    created_at: new Date(Date.now() - 7200000).toISOString()
  },
  {
    id: 'e6a88ab4-3e9d-4c3e-8fbf-b1a9f1cb2f03',
    title: 'Dewalt 20V MAX Cordless Drill Kit',
    price_cents: 12000,
    category: 'tools',
    store: { id: 's3', name: 'ReGear Manhattan Midtown', latitude: 40.7580, longitude: -73.9787 },
    status: 'active',
    created_at: new Date(Date.now() - 10800000).toISOString()
  },
  {
    id: 'e6a88ab4-3e9d-4c3e-8fbf-b1a9f1cb2f04',
    title: 'Canon EOS R5 Mirrorless Camera',
    price_cents: 299900,
    category: 'cameras',
    store: { id: 's1', name: 'ReGear Seattle Central', latitude: 47.6130, longitude: -122.3273 },
    status: 'active',
    created_at: new Date(Date.now() - 14400000).toISOString()
  },
  {
    id: 'e6a88ab4-3e9d-4c3e-8fbf-b1a9f1cb2f05',
    title: 'Yamaha P-125 Digital Piano',
    price_cents: 49900,
    category: 'instruments',
    store: { id: 's2', name: 'ReGear Austin South', latitude: 30.2452, longitude: -97.7797 },
    status: 'active',
    created_at: new Date(Date.now() - 18000000).toISOString()
  },
  {
    id: 'e6a88ab4-3e9d-4c3e-8fbf-b1a9f1cb2f06',
    title: 'Makita 7-1/4-Inch Corded Circular Saw',
    price_cents: 8900,
    category: 'tools',
    store: { id: 's3', name: 'ReGear Manhattan Midtown', latitude: 40.7580, longitude: -73.9787 },
    status: 'active',
    created_at: new Date(Date.now() - 21600000).toISOString()
  },
  {
    id: 'e6a88ab4-3e9d-4c3e-8fbf-b1a9f1cb2f07',
    title: 'Vintage Leica M6 Rangefinder Camera',
    price_cents: 350000,
    category: 'cameras',
    store: { id: 's1', name: 'ReGear Seattle Central', latitude: 47.6130, longitude: -122.3273 },
    status: 'active',
    created_at: new Date(Date.now() - 25200000).toISOString()
  },
  {
    id: 'e6a88ab4-3e9d-4c3e-8fbf-b1a9f1cb2f08',
    title: 'Gibson Les Paul Standard Guitar',
    price_cents: 240000,
    category: 'instruments',
    store: { id: 's2', name: 'ReGear Austin South', latitude: 30.2452, longitude: -97.7797 },
    status: 'sold',
    created_at: new Date(Date.now() - 28800000).toISOString()
  }
];

// Helper in-memory database storage for mock reservations in offline sandbox mode
let sandboxListingsDB: Listing[] = [...MOCK_LISTINGS];

export const resetSandboxDB = () => {
  sandboxListingsDB = [...MOCK_LISTINGS].map(l => ({ ...l }));
};

export const updateSandboxListing = (listingId: string, updates: Partial<Listing>) => {
  sandboxListingsDB = sandboxListingsDB.map(l => 
    l.id === listingId ? { ...l, ...updates } : l
  );
};

export const getSandboxDB = () => sandboxListingsDB;

interface UseListingsProps {
  category: string;
  priceMin: string;
  priceMax: string;
  statusFilter: string;
  page: number;
  pageSize: number;
}

export const useListings = (props: UseListingsProps) => {
  const { category, priceMin, priceMax, statusFilter, page, pageSize } = props;
  const [data, setData] = useState<PaginatedListings>({ count: 0, page: 1, page_size: 10, results: [] });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isSandbox, setIsSandbox] = useState<boolean>(false);
  const [refetchTrigger, setRefetchTrigger] = useState<number>(0);

  const refetch = useCallback(() => {
    setRefetchTrigger((prev: number) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const fetchData = async () => {
      // Build query string params
      const params = new URLSearchParams();
      if (category) params.append('category', category);
      if (priceMin) params.append('price_min', (parseFloat(priceMin) * 100).toString());
      if (priceMax) params.append('price_max', (parseFloat(priceMax) * 100).toString());
      if (statusFilter && statusFilter !== 'all') params.append('status', statusFilter);
      params.append('page', page.toString());
      params.append('page_size', pageSize.toString());

      const url = `http://localhost:8000/api/v1/listings/?${params.toString()}`;

      try {
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`HTTP error: ${response.status}`);
        }
        const json: PaginatedListings = await response.json();
        if (active) {
          setData(json);
          setError(null);
          setIsSandbox(false);
          setLoading(false);
        }
      } catch (err) {
        console.warn("Backend server not reached. Falling back to frontend sandbox demo data.");
        // Running in Sandbox demo mode (offline mockup fallback)
        if (active) {
          setIsSandbox(true);
          setError(null); // Clear error since we have a soft-landing fallback

          // Filter listings locally
          let filtered = sandboxListingsDB.filter(l => {
            if (category && l.category !== category) return false;
            if (priceMin && l.price_cents < parseFloat(priceMin) * 100) return false;
            if (priceMax && l.price_cents > parseFloat(priceMax) * 100) return false;
            if (statusFilter && statusFilter !== 'all' && l.status !== statusFilter) return false;
            if (!statusFilter && l.status === 'sold') return false; // Default exclude sold
            return true;
          });

          // Sort by recency
          filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

          // Paginate locally
          const offset = (page - 1) * pageSize;
          const paginated = filtered.slice(offset, offset + pageSize);

          setData({
            count: filtered.length,
            page,
            page_size: pageSize,
            results: paginated
          });
          setLoading(false);
        }
      }
    };

    fetchData();

    return () => {
      active = false;
    };
  }, [category, priceMin, priceMax, statusFilter, page, pageSize, refetchTrigger]);

  return { data, loading, error, isSandbox, refetch };
};

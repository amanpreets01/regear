import { useState, useEffect } from 'react';
import { useListings, resetSandboxDB } from './hooks/useListings';
import { useReserveListing } from './hooks/useReserveListing';
import { FilterBar } from './components/FilterBar';
import { ListingTable } from './components/ListingTable';
import { Notification, ToastMessage } from './components/Notification';
import { Listing } from './types';
import { Database, Info, RefreshCw, Sparkles, User as UserIcon } from 'lucide-react';

// Default seeded buyer UUID from backend seed_db
const DEFAULT_BUYER_ID = 'b9a88ab4-3e9d-4c3e-8fbf-b1a9f1cb2f00';

function App() {
  // App state
  const [buyerId, setBuyerId] = useState<string>(() => {
    return localStorage.getItem('regear_buyer_id') || DEFAULT_BUYER_ID;
  });
  
  const [category, setCategory] = useState<string>('');
  const [priceMin, setPriceMin] = useState<string>('');
  const [priceMax, setPriceMax] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const pageSize = 5;

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [localListings, setLocalListings] = useState<Listing[]>([]);

  // Custom data-fetching Hook
  const { data, loading, isSandbox, refetch } = useListings({
    category,
    priceMin,
    priceMax,
    statusFilter,
    page,
    pageSize
  });

  // Keep local listings state in sync with api returns to support optimistic updates
  useEffect(() => {
    if (data && data.results) {
      setLocalListings(data.results);
    }
  }, [data]);

  // Persist simulated buyer UUID
  useEffect(() => {
    localStorage.setItem('regear_buyer_id', buyerId);
  }, [buyerId]);

  // Toast dispatch helpers
  const showToast = (message: string, type: 'success' | 'error') => {
    const id = crypto.randomUUID();
    setToasts(prev => [...prev, { id, message, type }]);
  };

  const dismissToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Enable key listeners to dismiss toasts on ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && toasts.length > 0) {
        // Dismiss oldest toast
        dismissToast(toasts[0].id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toasts]);

  // Custom mutation hook
  const { reserveListing, isReserving } = useReserveListing({
    buyerId,
    isSandbox,
    onSuccess: (res) => {
      showToast(
        `Unit successfully reserved for 30 minutes! ${
          res.message ? `(${res.message})` : ''
        } Reservation ID: ${res.id.slice(0, 8)}`,
        'success'
      );
      refetch(); // Fetch latest server state in background
    },
    onFailure: (err) => {
      showToast(err.message, 'error');
    }
  });

  const handleReserve = (listing: Listing) => {
    // Fire reserve sequence with local state updater for optimistic update
    reserveListing(listing, setLocalListings);
  };

  // Local expiry handler: flips state to active if countdown hits 0
  const handleExpire = (listingId: string) => {
    setLocalListings(prev => 
      prev.map(l => {
        if (l.id === listingId) {
          showToast(`Holding period expired for "${l.title}". It is now available for others.`, 'error');
          return {
            ...l,
            status: 'active',
            current_reservation: null
          };
        }
        return l;
      })
    );
    refetch(); // Refetch database state in background
  };

  const handleResetFilters = () => {
    setCategory('');
    setPriceMin('');
    setPriceMax('');
    setStatusFilter('all');
    setPage(1);
  };

  const resetSandbox = () => {
    resetSandboxDB();
    refetch();
    showToast("Sandbox memory state reset successfully.", "success");
  };

  return (
    <div className="app-container">
      {/* Floating Notifications Container */}
      <div 
        style={{
          position: 'fixed',
          top: '24px',
          right: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          zIndex: 9999,
          pointerEvents: 'none',
          width: '100%',
          maxWidth: '380px'
        }}
      >
        {toasts.map(toast => (
          <Notification key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>

      <header>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h1>ReGear Marketplace</h1>
            <p>Pre-owned inventory intake, listings, and checkout control</p>
          </div>
          
          {/* Connection Status & Profile Setup */}
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Status indicator */}
            <div 
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 14px',
                borderRadius: '10px',
                fontSize: '0.85rem',
                fontWeight: '600',
                backgroundColor: isSandbox ? 'rgba(245, 158, 11, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                border: `1px solid ${isSandbox ? 'rgba(245, 158, 11, 0.2)' : 'rgba(16, 185, 129, 0.2)'}`,
                color: isSandbox ? 'var(--color-amber)' : 'var(--color-teal)'
              }}
            >
              {isSandbox ? (
                <>
                  <Sparkles size={16} />
                  <span>Sandbox Demonstration Mode</span>
                </>
              ) : (
                <>
                  <Database size={16} />
                  <span>Postgres API Live</span>
                </>
              )}
            </div>

            <button 
              onClick={() => refetch()}
              aria-label="Refresh listings"
              style={{
                padding: '10px',
                borderRadius: '10px',
                backgroundColor: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--border-glass)',
                color: 'var(--text-secondary)'
              }}
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Simulator Control Board */}
      <div 
        className="glass-panel"
        style={{
          padding: '20px',
          marginBottom: '24px',
          borderLeft: `4px solid ${isSandbox ? 'var(--color-amber)' : 'var(--color-teal)'}`,
          backgroundColor: 'rgba(255,255,255,0.01)'
        }}
      >
        <div style={{ display: 'flex', gap: '20px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <UserIcon size={20} className="text-cyan" />
            <div>
              <div style={{ fontWeight: '700', fontSize: '0.95rem' }}>Active Customer Profile</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Buyer ID:</span>
                <input
                  type="text"
                  value={buyerId}
                  onChange={(e) => setBuyerId(e.target.value)}
                  style={{
                    backgroundColor: 'rgba(0,0,0,0.2)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: '4px',
                    color: '#fff',
                    padding: '2px 8px',
                    fontSize: '0.8rem',
                    width: '260px',
                    fontFamily: 'monospace'
                  }}
                  placeholder="Paste Buyer UUID"
                />
              </div>
            </div>
          </div>

          {isSandbox && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', maxWidth: '400px', lineHeight: '1.4' }}>
                <Info size={14} style={{ display: 'inline', marginRight: '4px', verticalAlign: 'text-bottom' }} />
                <strong>Interactive Sandbox triggers:</strong> Makita circular saw rolls back due to a 422 error, Yamaha piano causes a 409 conflict, and Dewalt drill fails with a 500 error.
              </div>
              <button 
                onClick={resetSandbox}
                style={{
                  fontSize: '0.75rem',
                  padding: '6px 12px',
                  backgroundColor: 'rgba(245, 158, 11, 0.1)',
                  color: 'var(--color-amber)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  borderRadius: '6px'
                }}
              >
                Reset DB
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <FilterBar
        category={category}
        setCategory={(val) => { setCategory(val); setPage(1); }}
        priceMin={priceMin}
        setPriceMin={(val) => { setPriceMin(val); setPage(1); }}
        priceMax={priceMax}
        setPriceMax={(val) => { setPriceMax(val); setPage(1); }}
        statusFilter={statusFilter}
        setStatusFilter={(val) => { setStatusFilter(val); setPage(1); }}
        onReset={handleResetFilters}
      />

      {/* Main Table */}
      <ListingTable
        listings={localListings}
        currentUserId={buyerId}
        loading={loading}
        isReservingId={isReserving}
        page={page}
        pageSize={pageSize}
        totalCount={data.count}
        onPageChange={setPage}
        onReserve={handleReserve}
        onExpire={handleExpire}
      />
    </div>
  );
}

export default App;

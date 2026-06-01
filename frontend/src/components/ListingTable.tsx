import React from 'react';
import { Listing } from '../types';
import { ListingRow } from './ListingRow';
import { ShieldAlert, ArrowLeft, ArrowRight } from 'lucide-react';

interface ListingTableProps {
  listings: Listing[];
  currentUserId: string;
  loading: boolean;
  isReservingId: string | null;
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (newPage: number) => void;
  onReserve: (listing: Listing) => void;
  onExpire: (listingId: string) => void;
}

export const ListingTable: React.FC<ListingTableProps> = ({
  listings,
  currentUserId,
  loading,
  isReservingId,
  page,
  pageSize,
  totalCount,
  onPageChange,
  onReserve,
  onExpire
}) => {
  const totalPages = Math.ceil(totalCount / pageSize) || 1;

  if (loading) {
    // Premium loading state with pulsing skeleton placeholders
    return (
      <div className="glass-panel" style={{ padding: '20px', minHeight: '300px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {[...Array(5)].map((_, i) => (
          <div key={i} style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '16px',
            borderBottom: '1px solid var(--border-glass)',
            animation: 'pulseGlow 2s infinite ease-in-out'
          }}>
            <div style={{ display: 'flex', gap: '16px', width: '60%' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: 'var(--color-steel)' }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '70%' }}>
                <div style={{ height: '14px', width: '80%', borderRadius: '4px', backgroundColor: 'var(--color-steel)' }} />
                <div style={{ height: '10px', width: '40%', borderRadius: '4px', backgroundColor: 'var(--color-steel)' }} />
              </div>
            </div>
            <div style={{ width: '20%', display: 'flex', gap: '12px', alignItems: 'center', justifyContent: 'flex-end' }}>
              <div style={{ height: '14px', width: '50px', borderRadius: '4px', backgroundColor: 'var(--color-steel)' }} />
              <div style={{ height: '36px', width: '80px', borderRadius: '8px', backgroundColor: 'var(--color-steel)' }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="glass-panel" style={{ overflow: 'hidden' }}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-glass)', backgroundColor: 'rgba(255,255,255,0.02)' }}>
              <th style={{ padding: '16px 20px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>Category</th>
              <th style={{ padding: '16px 20px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>Item Details</th>
              <th style={{ padding: '16px 20px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>Intake Store Location</th>
              <th style={{ padding: '16px 20px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>Price</th>
              <th style={{ padding: '16px 20px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.05em' }}>Status</th>
              <th style={{ padding: '16px 20px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.05em', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {listings.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '60px 20px', textAlign: 'center' }}>
                  <ShieldAlert size={48} style={{ color: 'var(--text-muted)', marginBottom: '12px' }} />
                  <h3 style={{ margin: '0 0 4px 0', fontWeight: '600', color: 'var(--text-primary)' }}>No Listings Found</h3>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Try adjusting your search filters or page range.</p>
                </td>
              </tr>
            ) : (
              listings.map((l) => (
                <ListingRow
                  key={l.id}
                  listing={l}
                  currentUserId={currentUserId}
                  isReserving={isReservingId === l.id}
                  onReserve={onReserve}
                  onExpire={onExpire}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {listings.length > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 24px',
          borderTop: '1px solid var(--border-glass)',
          backgroundColor: 'rgba(255,255,255,0.01)',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Showing page <strong style={{ color: 'var(--text-primary)' }}>{page}</strong> of <strong style={{ color: 'var(--text-primary)' }}>{totalPages}</strong> ({totalCount} total items)
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              aria-label="Go to previous page"
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                backgroundColor: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--border-glass)',
                color: page <= 1 ? 'var(--text-muted)' : 'var(--text-primary)',
                cursor: page <= 1 ? 'not-allowed' : 'pointer'
              }}
            >
              <ArrowLeft size={14} />
              Prev
            </button>
            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              aria-label="Go to next page"
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                backgroundColor: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--border-glass)',
                color: page >= totalPages ? 'var(--text-muted)' : 'var(--text-primary)',
                cursor: page >= totalPages ? 'not-allowed' : 'pointer'
              }}
            >
              Next
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
export default ListingTable;

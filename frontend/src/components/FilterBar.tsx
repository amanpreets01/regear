import React from 'react';
import { RotateCcw } from 'lucide-react';

interface FilterBarProps {
  category: string;
  setCategory: (val: string) => void;
  priceMin: string;
  setPriceMin: (val: string) => void;
  priceMax: string;
  setPriceMax: (val: string) => void;
  statusFilter: string;
  setStatusFilter: (val: string) => void;
  onReset: () => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  category,
  setCategory,
  priceMin,
  setPriceMin,
  priceMax,
  setPriceMax,
  statusFilter,
  setStatusFilter,
  onReset
}) => {
  return (
    <div 
      className="glass-panel"
      style={{
        padding: '24px',
        marginBottom: '24px',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '16px',
        alignItems: 'flex-end',
        justifyContent: 'space-between'
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', flexGrow: 1 }}>
        {/* Category Select */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '160px' }}>
          <label htmlFor="filter-category" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
            Category
          </label>
          <select
            id="filter-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              backgroundColor: 'rgba(255,255,255,0.05)',
              border: '1px solid var(--border-glass)',
              color: 'var(--text-primary)',
              outline: 'none',
              fontFamily: 'inherit',
              cursor: 'pointer'
            }}
          >
            <option value="">All Categories</option>
            <option value="cameras">Cameras</option>
            <option value="instruments">Musical Instruments</option>
            <option value="tools">Power Tools</option>
          </select>
        </div>

        {/* Status Select */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '160px' }}>
          <label htmlFor="filter-status" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
            Status
          </label>
          <select
            id="filter-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              backgroundColor: 'rgba(255,255,255,0.05)',
              border: '1px solid var(--border-glass)',
              color: 'var(--text-primary)',
              outline: 'none',
              fontFamily: 'inherit',
              cursor: 'pointer'
            }}
          >
            <option value="all">All Items</option>
            <option value="active">Available</option>
            <option value="reserved">Reserved</option>
            <option value="sold">Sold</option>
          </select>
        </div>

        {/* Min Price */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '120px' }}>
          <label htmlFor="filter-price-min" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
            Min Price ($)
          </label>
          <input
            id="filter-price-min"
            type="number"
            placeholder="0"
            value={priceMin}
            onChange={(e) => setPriceMin(e.target.value)}
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              backgroundColor: 'rgba(255,255,255,0.05)',
              border: '1px solid var(--border-glass)',
              color: 'var(--text-primary)',
              outline: 'none',
              width: '100%',
              boxSizing: 'border-box',
              fontFamily: 'inherit'
            }}
          />
        </div>

        {/* Max Price */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '120px' }}>
          <label htmlFor="filter-price-max" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
            Max Price ($)
          </label>
          <input
            id="filter-price-max"
            type="number"
            placeholder="9999"
            value={priceMax}
            onChange={(e) => setPriceMax(e.target.value)}
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              backgroundColor: 'rgba(255,255,255,0.05)',
              border: '1px solid var(--border-glass)',
              color: 'var(--text-primary)',
              outline: 'none',
              width: '100%',
              boxSizing: 'border-box',
              fontFamily: 'inherit'
            }}
          />
        </div>
      </div>

      {/* Control Buttons */}
      <div style={{ display: 'flex', gap: '10px' }}>
        <button
          onClick={onReset}
          style={{
            padding: '10px 16px',
            borderRadius: '8px',
            backgroundColor: 'rgba(255,255,255,0.05)',
            color: 'var(--text-secondary)',
            fontSize: '0.9rem',
            border: '1px solid var(--border-glass)',
          }}
          onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'}
          onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'}
        >
          <RotateCcw size={16} />
          Reset
        </button>
      </div>
    </div>
  );
};
export default FilterBar;

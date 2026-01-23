import React, { useState, useEffect, useMemo } from 'react';

interface Props {
  locations: any[];
  onSelect: (loc: any | null) => void;
  onSearch: (val: string) => void;
  onUpload: (locationId: string, file: File, note: string) => void;
  onDeletePhoto: (url: string, locationId: string) => void;
  onViewImage: (url: string) => void;
  loading: boolean;
  selectedImage: string | null;
  onCloseImage: () => void;
  selectedLocation: any | null;
  isAutoRotate: boolean;
  onToggleRotate: () => void;
  photoDescriptions?: Record<string, string>;
}

const ImageViewer: React.FC<{
  src: string | null;
  onClose: () => void;
  description?: string;
}> = ({ src, onClose, description }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-2xl animate-fade-in cursor-zoom-out p-4"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="fixed top-6 right-6 md:top-12 md:right-12 z-[110] group flex flex-col items-center gap-2 cursor-pointer transition-all active:scale-95"
      >
        <div className="w-10 h-10 rounded-full border border-white/20 flex items-center justify-center bg-black/40 text-white/60 group-hover:bg-red-500/20 group-hover:border-red-500/50 group-hover:text-red-400 transition-all duration-300">
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </div>
        <span className="text-[8px] font-mono tracking-[0.3em] font-bold text-white/30 group-hover:text-red-400/60 uppercase transition-colors">CLOSE</span>
      </button>

      <div
        className="relative max-w-full md:max-w-[90vw] max-h-[90vh] flex flex-col items-center cursor-default"
        onClick={e => e.stopPropagation()}
      >
        <div className="relative bg-cyan-500/5 rounded-2xl p-1.5 border border-white/10 shadow-[0_0_80px_rgba(0,0,0,0.8)] overflow-hidden">
          <img
            src={src}
            crossOrigin="anonymous"
            alt="Travel Memory"
            className="max-w-full max-h-[60vh] md:max-h-[75vh] object-contain rounded-xl shadow-2xl block"
          />
        </div>

        {description && (
          <div className="mt-6 md:mt-8 px-6 md:px-8 py-3 bg-[#0a0f14]/80 backdrop-blur-xl border border-cyan-500/20 rounded-lg shadow-[0_0_40px_rgba(0,0,0,0.5)] animate-fade-in max-w-xl">
            <div className="text-[10px] md:text-[11px] font-mono text-white tracking-wide text-center leading-relaxed">
              {description}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const SecurityModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (password: string) => void;
  title: string;
}> = ({ isOpen, onClose, onSuccess, title }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const correctPassword = import.meta.env.VITE_UPLOAD_PASSWORD;
    if (password === correctPassword) {
      onSuccess(password);
      setPassword('');
      setError(false);
    } else {
      setError(true);
      setTimeout(() => setError(false), 1000);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
      <div className={`glass-panel w-full max-w-sm rounded-xl p-8 relative border-cyan-500/30 shadow-[0_0_100px_rgba(34,211,238,0.2)] transition-all duration-300 ${error ? 'border-red-500/50 shadow-red-500/20 translate-x-1' : ''}`}>
        <button onClick={onClose} className="absolute top-6 right-6 text-white/20 hover:text-white transition-colors">✕</button>

        <div className="mb-8">
          <div className="text-[10px] font-mono text-cyan-400/60 uppercase tracking-[0.3em] mb-2">{title}</div>
          <h2 className="text-xl text-white font-orbitron font-bold tracking-[0.1em] uppercase">SECURITY_AUTH</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-1">
            <label className="text-[8px] text-cyan-500 font-mono font-bold tracking-[0.2em] uppercase opacity-60">ACCESS_KEY</label>
            <input
              type="password"
              autoFocus
              placeholder="ENTER_S_KEY..."
              className={`w-full bg-cyan-950/20 border rounded-lg px-4 py-3 text-white text-sm font-mono focus:outline-none transition-all placeholder-white/5 ${error ? 'border-red-500/50 bg-red-500/5' : 'border-white/10 focus:border-cyan-500/50'}`}
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
            />
            {error && <div className="text-red-400 text-[10px] font-mono mt-2 animate-pulse">INVALID_KEY_ACCESS_DENIED</div>}
          </div>

          <button type="submit" className="w-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-400 font-mono font-black py-4 rounded-lg transition-all hover:bg-cyan-500/30 active:scale-95 uppercase tracking-[0.3em] text-[11px]">
            VERIFY_IDENTITY
          </button>
        </form>
      </div>
    </div>
  );
};

const UploadModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  locations: any[];
  onUpload: (id: string, file: File, note: string) => void;
}> = ({ isOpen, onClose, locations, onUpload }) => {
  const [locId, setLocId] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const filtered = useMemo(() => {
    return [...locations]
      .filter(l => l.id !== '100000_JD')
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [locations]);

  const worldLocs = filtered.filter(l => l.category === 'WORLD');
  const chnLocs = filtered.filter(l => l.category === 'CHN');

  useEffect(() => {
    if (isOpen && !locId && filtered.length > 0) {
      setLocId(filtered[0].id);
    }
  }, [isOpen, locId, filtered]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (file && locId) {
      onUpload(locId, file, note);
      onClose();
      setNote('');
      setFile(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="glass-panel w-full max-w-md rounded-xl p-6 md:p-8 relative animate-fade-in border-cyan-500/30 shadow-[0_0_100px_rgba(34,211,238,0.15)]" onClick={e => e.stopPropagation()}>
        <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-cyan-500/50 -translate-x-1 -translate-y-1" />
        <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-cyan-500/50 translate-x-1 -translate-y-1" />
        <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-cyan-500/50 -translate-x-1 translate-y-1" />
        <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-cyan-500/50 translate-x-1 translate-y-1" />

        <button onClick={onClose} className="absolute top-6 right-6 text-white/20 hover:text-white transition-colors">✕</button>

        <div className="mb-6 md:mb-8">
          <h2 className="text-xl md:text-2xl text-white font-orbitron font-bold tracking-[0.1em] uppercase">INIT_UPLOAD</h2>
          <div className="text-cyan-400 font-orbitron font-bold text-xs md:text-sm tracking-[0.2em] mt-1 opacity-80">NEW_MEMORY</div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 md:space-y-6">
          <div className="space-y-1">
            <label className="text-[8px] md:text-[9px] text-cyan-500 font-mono font-bold tracking-[0.2em] uppercase opacity-60">SECTOR SEARCH & TARGET</label>
            <div className="text-white font-bold text-base md:text-lg tracking-tight mb-1 md:mb-2 uppercase">DESTINATION</div>
            <select
              className="w-full bg-cyan-950/20 border border-white/10 rounded-lg px-3 md:px-4 py-2 md:py-3 text-white text-xs md:text-sm focus:border-cyan-500/50 outline-none appearance-none cursor-pointer hover:bg-white/5 transition-all"
              value={locId}
              onChange={e => setLocId(e.target.value)}
            >
              {chnLocs.length > 0 && (
                <optgroup label="CHINA PROVINCES" className="bg-gray-950 text-cyan-500 font-mono text-[10px]">
                  {chnLocs.map((l: any) => (
                    <option key={l.id} value={l.id} className="bg-gray-950 text-white font-sans text-xs md:text-sm">{l.name}</option>
                  ))}
                </optgroup>
              )}
              {worldLocs.length > 0 && (
                <optgroup label="GLOBAL REGIONS" className="bg-gray-950 text-cyan-500 font-mono text-[10px]">
                  {worldLocs.map((l: any) => (
                    <option key={l.id} value={l.id} className="bg-gray-950 text-white font-sans text-xs md:text-sm">{l.name}</option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[8px] md:text-[9px] text-cyan-500 font-mono font-bold tracking-[0.2em] uppercase opacity-60">DESCRIPTION</label>
            <input
              type="text"
              placeholder="Enter log details..."
              className="w-full bg-cyan-950/20 border border-white/10 rounded-lg px-3 md:px-4 py-2 md:py-3 text-white text-xs md:text-sm focus:border-cyan-500/50 outline-none placeholder-white/10 hover:bg-white/5 transition-all mt-1 md:mt-2"
              value={note}
              onChange={e => setNote(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[8px] md:text-[9px] text-cyan-500 font-mono font-bold tracking-[0.2em] uppercase opacity-60">VISUAL ARTIFACT</label>
            <div className="text-white font-bold text-base md:text-lg tracking-tight mb-1 md:mb-2 uppercase">PHOTOS</div>
            <div className="relative group border border-dashed border-white/10 rounded-lg p-6 md:p-8 hover:border-cyan-500/40 transition-all text-center bg-white/[0.02]">
              <input type="file" accept="image/*" required className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" onChange={e => setFile(e.target.files?.[0] || null)} />
              <div className="text-[9px] md:text-[10px] font-mono text-white/20 group-hover:text-cyan-400 transition-colors uppercase tracking-widest break-all">
                {file ? file.name : 'TARGET IMAGE REQUIRED'}
              </div>
            </div>
          </div>

          <button type="submit" disabled={!file} className="w-full bg-cyan-500/20 border border-cyan-500/40 text-cyan-400 font-mono font-black py-3 md:py-4 rounded-lg mt-2 md:mt-4 transition-all hover:bg-cyan-500/30 active:scale-95 disabled:opacity-20 uppercase tracking-[0.2em] md:tracking-[0.3em] text-[10px] md:text-[11px]">
            DEPLOY_LOG
          </button>
        </form>
      </div>
    </div>
  );
};

export const LeftPanel: React.FC<Props> = ({
  locations, onSelect, onSearch, onUpload, onDeletePhoto, onViewImage, loading, selectedImage, onCloseImage, selectedLocation, isAutoRotate, onToggleRotate, photoDescriptions = {}
}) => {
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [securityAction, setSecurityAction] = useState<{ type: 'UPLOAD' } | { type: 'DELETE', url: string, locId: string } | null>(null);
  const [searchValue, setSearchValue] = useState('');
  const [isHidden, setIsHidden] = useState(false);

  const activeLocations = useMemo(() =>
    locations.filter(loc => loc.photoCount > 0 && loc.id !== '100000_JD'),
    [locations]
  );

  const filteredLocations = useMemo(() =>
    activeLocations.filter(loc => loc.name.toLowerCase().includes(searchValue.toLowerCase())),
    [activeLocations, searchValue]
  );

  return (
    <>
      <div
        className={`fixed top-0 left-0 h-full w-full md:w-[420px] p-4 md:p-8 z-20 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none flex flex-col md:justify-center justify-end ${isHidden
          ? 'translate-y-full md:translate-y-0 md:-translate-x-[440px]'
          : 'translate-x-0 translate-y-0'
          }`}
      >
        <div className="glass-panel w-full max-h-[85vh] md:max-h-[90vh] rounded-t-2xl md:rounded-2xl p-6 md:p-8 pointer-events-auto flex flex-col animate-fade-in border-white/5 relative">

          {/* Side Collapse Handle (Desktop) - Middle of Panel */}
          <button
            onClick={() => setIsHidden(true)}
            className="absolute -right-6 top-1/2 -translate-y-1/2 w-6 h-20 bg-black/60 backdrop-blur-md border border-l-0 border-cyan-500/30 rounded-r-lg hidden md:flex items-center justify-center hover:bg-cyan-500/10 transition-all group/sidehide cursor-pointer"
            title="Collapse Panel"
          >
            <svg className="w-3 h-3 text-cyan-400 opacity-60 group-hover/sidehide:opacity-100 transition-opacity" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          {/* Mobile Collapse Handle (Chevron) - Anchored to Top of Panel */}
          <button
            onClick={() => setIsHidden(true)}
            className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-full w-20 h-8 md:hidden flex items-center justify-center bg-black/60 backdrop-blur-md border border-b-0 border-white/10 rounded-t-xl group/mobhide cursor-pointer"
          >
            <svg className="w-5 h-5 text-white/40 group-hover/mobhide:text-cyan-400 transition-colors animate-bounce" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <path d="M19 13l-7 7-7-7" />
            </svg>
          </button>

          <div className="relative mb-6">
            <div className="relative">
              {!selectedLocation ? (
                /* Full Branding Header (Initial View) */
                <div className="flex flex-col gap-4 animate-fade-in group">
                  <h1 className="text-3xl md:text-4xl font-orbitron text-white tracking-[0.15em] leading-none whitespace-nowrap">SHIRONEKO</h1>

                  <div className="flex items-center justify-between gap-4">
                    <div className="flex-1 flex flex-col gap-1 border-l border-cyan-500/30 pl-3 py-1 bg-cyan-500/5 rounded-r-lg group-hover:bg-cyan-500/10 transition-colors">
                      <div className="flex items-center gap-2">
                        <span className="text-[8px] md:text-[10px] font-mono font-bold text-cyan-400 tracking-[0.2em] md:tracking-[0.3em] uppercase opacity-90">TRAVEL LOGS</span>
                        <div className="h-px flex-1 bg-cyan-500/20" />
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[9px] md:text-[10px] font-mono font-bold text-cyan-400 tracking-[0.2em] md:tracking-[0.3em] uppercase">
                          {loading ? '--' : activeLocations.length} FOOTPRINTS
                        </span>
                        <div className="w-1.5 h-1.5 bg-cyan-400 animate-pulse rounded-full flex-shrink-0 shadow-[0_0_8px_rgba(34,211,238,0.6)]" />
                      </div>
                    </div>

                    {/* Action Buttons (Aligned with logs) */}
                    <div className="flex flex-shrink-0 items-center">
                      <button
                        onClick={() => setSecurityAction({ type: 'UPLOAD' })}
                        className="w-10 h-10 md:w-11 md:h-11 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 rounded-xl flex items-center justify-center transition-all group/up active:scale-95 shadow-[0_0_25px_rgba(34,211,238,0.15)]"
                        title="New Log"
                      >
                        <span className="text-cyan-400 text-2xl font-light group-hover/up:scale-110 transition-transform leading-none">+</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* Minimalist System Status Bar (Detail View) */
                <div className="flex items-center justify-between gap-4 animate-fade-in">
                  <div className="flex flex-col gap-1.5 opacity-60">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_rgba(34,211,238,0.5)]" />
                      <span className="text-[8px] font-mono font-bold text-white tracking-[0.2em] uppercase">SYSTEM_ONLINE</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="h-[1px] w-12 bg-gradient-to-r from-cyan-400/50 to-transparent" />
                      <span className="text-[7px] font-mono text-cyan-400/60 uppercase tracking-[0.3em]">TARGET_LOCKED</span>
                    </div>
                  </div>

                  {/* Action Buttons (Detail State) */}
                  <div className="flex flex-shrink-0 items-center gap-2.5 md:gap-3">
                    <button
                      onClick={() => { onSelect(null); onCloseImage(); }}
                      className="w-10 h-10 bg-cyan-500/5 hover:bg-cyan-500/20 border border-cyan-500/30 rounded-xl flex items-center justify-center transition-all group/ret active:scale-95 shadow-[0_0_20px_rgba(34,211,238,0.05)]"
                      title="Return to Globe"
                    >
                      <svg className="w-4 h-4 text-cyan-400 group-hover/ret:-translate-x-0.5 transition-transform" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M19 12H5M12 19l-7-7 7-7" />
                      </svg>
                    </button>
                    <button
                      onClick={() => setSecurityAction({ type: 'UPLOAD' })}
                      className="w-10 h-10 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 rounded-xl flex items-center justify-center transition-all group/up active:scale-95 shadow-[0_0_25px_rgba(34,211,238,0.15)]"
                      title="New Log"
                    >
                      <span className="text-cyan-400 text-2xl font-light group-hover/up:scale-110 transition-transform leading-none">+</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {selectedLocation ? (
            <div className="flex-1 flex flex-col overflow-hidden animate-fade-in">
              <div className="mb-4 md:mb-6 p-4 md:p-5 rounded-xl bg-cyan-950/20 border border-cyan-500/20">
                <div className="flex justify-between items-center mb-1">
                  <h3 className="text-base md:text-lg font-bold text-white tracking-tight break-words pr-2">{selectedLocation.name}</h3>
                  {selectedLocation.isAuroraZone && (
                    <div className="text-[7px] text-green-400 border border-green-500/30 px-1.5 py-0.5 rounded font-mono font-bold animate-pulse whitespace-nowrap">AURORA_CORE</div>
                  )}
                </div>
                <div className="text-[8px] md:text-[9px] font-mono text-cyan-500/60 uppercase tracking-widest">
                  Artifacts Count: {selectedLocation.photoCount}
                </div>
              </div>

              {selectedImage && photoDescriptions[selectedImage] && (
                <div className="mb-4 md:mb-6 p-3 md:p-4 bg-cyan-500/10 border border-cyan-500/40 rounded-lg animate-fade-in">
                  <div className="text-[8px] md:text-[9px] font-mono font-bold text-cyan-400 tracking-[0.2em] uppercase mb-1.5 opacity-80">DESCRIPTION</div>
                  <p className="text-white text-xs leading-relaxed italic break-words">{photoDescriptions[selectedImage]}</p>
                </div>
              )}

              <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar grid grid-cols-2 gap-2 md:gap-3 pb-4">
                {selectedLocation.photos.map((url: string, idx: number) => (
                  <div
                    key={`${selectedLocation.id}-${idx}`}
                    className={`aspect-square rounded-lg overflow-hidden bg-white/5 border hover:border-cyan-500/40 cursor-pointer transition-all hover:scale-[1.02] group relative ${selectedImage === url ? 'ring-2 ring-cyan-500 border-cyan-500 shadow-[0_0_15px_rgba(34,211,238,0.3)]' : 'border-white/10'}`}
                  >
                    <img
                      src={url}
                      crossOrigin="anonymous"
                      alt="Memory"
                      className={`w-full h-full object-cover transition-all duration-500 ${selectedImage === url ? 'opacity-100' : 'opacity-90 group-hover:opacity-100'}`}
                      onClick={() => onViewImage(url)}
                    />
                    <button onClick={(e) => {
                      e.stopPropagation();
                      setSecurityAction({ type: 'DELETE', url, locId: selectedLocation.id });
                    }} className="absolute top-2 right-2 w-6 h-6 bg-red-500/80 text-white rounded-md opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center text-[10px]">✕</button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="mb-6 md:mb-8 relative group">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-cyan-400/30 font-mono text-[10px] md:text-xs select-none tracking-widest leading-none pointer-events-none">{searchValue ? '' : '>'}</div>
                <input
                  type="text"
                  placeholder="SEARCH REGION"
                  className="w-full bg-white/[0.03] border border-white/5 rounded-lg pl-8 pr-5 py-3 md:py-4 text-[10px] md:text-[11px] font-mono text-white focus:outline-none focus:border-cyan-500/40 transition-all placeholder-white/10 uppercase tracking-widest"
                  value={searchValue}
                  onChange={(e) => { setSearchValue(e.target.value); onSearch(e.target.value); }}
                />
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 md:space-y-3 pr-3 custom-scrollbar">
                {loading ? (
                  <div className="text-white/20 text-[8px] md:text-[9px] font-mono tracking-[0.3em] text-center py-24 animate-pulse uppercase">Syncing Planetary Grid...</div>
                ) : filteredLocations.map((loc) => (
                  <div
                    key={loc.id}
                    onClick={() => onSelect(loc)}
                    className={`group cursor-pointer rounded-xl p-3 md:p-4 border transition-all duration-300 relative overflow-hidden ${selectedLocation?.id === loc.id
                      ? 'bg-cyan-500/5 border-cyan-500/40'
                      : 'bg-white/[0.02] border-transparent hover:border-white/10 hover:bg-white/[0.04]'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-1 md:mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`font-bold text-xs md:text-sm tracking-tight transition-colors ${selectedLocation?.id === loc.id ? 'text-cyan-300' : 'text-white/80 group-hover:text-white'}`}>
                          {loc.name}
                        </span>
                        {loc.isAuroraZone && <div className="w-1 md:w-1.5 h-1 md:h-1.5 rounded-full bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.8)]" />}
                      </div>
                      <span className="text-[7px] md:text-[8px] font-mono font-bold text-white/30 uppercase tracking-[0.2em]">{loc.photoCount} EXP</span>
                    </div>
                    <div className="text-[8px] md:text-[9px] text-cyan-500/30 font-mono tracking-[0.15em] flex gap-3 md:gap-4 uppercase">
                      <span>L: {loc.coords.lat.toFixed(2)}</span>
                      <span>G: {loc.coords.lng.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
                {!loading && filteredLocations.length === 0 && (
                  <div className="text-white/10 text-[8px] md:text-[9px] font-mono text-center py-10 uppercase tracking-widest">No Signals Captured</div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Side Restore Tab - Visible when panel is hidden */}
      <div className={`fixed left-0 top-1/2 -translate-y-1/2 z-20 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${isHidden ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-full'} hidden md:flex`}>
        <button
          onClick={() => setIsHidden(false)}
          className="group w-14 h-64 bg-black/60 backdrop-blur-3xl border-r border-y border-cyan-500/20 rounded-r-xl flex items-center justify-center hover:bg-cyan-500/10 transition-all relative overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.8)]"
        >
          <div className="flex flex-col items-center gap-4 py-6 w-full h-full justify-center">
            <span className="text-cyan-400 text-sm animate-pulse">▶</span>
            <div className="[writing-mode:vertical-lr] text-[10px] md:text-[11px] font-mono font-black text-cyan-400 tracking-[0.4em] uppercase whitespace-nowrap leading-none pr-1 opacity-70 group-hover:opacity-100 transition-opacity">SYSTEM_LOGS</div>
          </div>
          <div className="absolute inset-y-0 right-0 w-[1px] bg-cyan-500/20" />
        </button>
      </div>

      {/* Mobile-only Restore Button */}
      {isHidden && (
        <button
          onClick={() => setIsHidden(false)}
          className="fixed bottom-8 left-6 z-30 md:hidden bg-cyan-500/20 backdrop-blur-xl border border-cyan-500/40 rounded-full w-14 h-14 flex items-center justify-center animate-fade-in shadow-[0_0_40px_rgba(34,211,238,0.4)] active:scale-90"
        >
          <svg className="w-8 h-8 text-cyan-400 animate-bounce" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 15l-6-6-6 6" />
          </svg>
        </button>
      )}


      {/* Rotation Control */}
      <div className="fixed bottom-8 right-6 md:bottom-8 md:right-8 z-10 flex flex-col items-end gap-4 md:gap-5">
        <button
          onClick={onToggleRotate}
          className={`w-12 h-12 md:w-14 md:h-14 rounded-full border flex items-center justify-center transition-all duration-500 pointer-events-auto shadow-2xl ${isAutoRotate ? 'bg-cyan-500/10 border-cyan-500 shadow-[0_0_20px_rgba(34,211,238,0.4)]' : 'bg-black/60 border-white/20'
            }`}
        >
          <svg className={`w-5 h-5 md:w-6 md:h-6 transition-transform duration-1000 ${isAutoRotate ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke={isAutoRotate ? "#22d3ee" : "rgba(255,255,255,0.4)"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a9 9 0 1 1-6.219-8.56" />
            <path d="M22 2v6h-6" />
          </svg>
        </button>
      </div>

      <UploadModal isOpen={isUploadOpen} onClose={() => setIsUploadOpen(false)} locations={locations} onUpload={onUpload} />
      <SecurityModal
        isOpen={!!securityAction}
        onClose={() => setSecurityAction(null)}
        title={securityAction?.type === 'UPLOAD' ? 'AUTHORIZING_UPLOAD_ACCESS' : 'AUTHORIZING_DELETION_ACCESS'}
        onSuccess={() => {
          if (securityAction?.type === 'UPLOAD') {
            setIsUploadOpen(true);
          } else if (securityAction?.type === 'DELETE') {
            onDeletePhoto(securityAction.url, securityAction.locId);
          }
          setSecurityAction(null);
        }}
      />
      <ImageViewer
        src={selectedImage}
        onClose={onCloseImage}
        description={selectedImage ? photoDescriptions[selectedImage] : undefined}
      />
    </>
  );
};
import React from 'react';
import { Search, Bell, Settings } from 'lucide-react';

export const TopBar = ({ title = "IsiLink" }) => {
  return (
    <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-xl shadow-[0_8px_32px_0_rgba(63,41,97,0.06)] h-16 px-6 flex justify-between items-center">
      <div className="flex items-center gap-8 w-full max-w-7xl mx-auto">
        <span className="text-2xl font-black text-primary italic font-headline tracking-tight">
          {title}
        </span>
        
        <div className="flex-1 max-w-xl relative hidden md:block">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-outline" size={18} />
          <input 
            className="w-full bg-surface-container-high border-none rounded-full py-2.5 pl-12 pr-4 focus:ring-2 focus:ring-primary/20 focus:bg-surface-container-lowest transition-all text-sm font-medium"
            placeholder="Search for creators or friends..."
            type="text"
          />
        </div>

        <div className="flex items-center gap-4">
          <button className="p-2 rounded-full hover:bg-primary/5 transition-all active:scale-95 text-on-surface-variant">
            <Bell size={20} />
          </button>
          <button className="p-2 rounded-full hover:bg-primary/5 transition-all active:scale-95 text-on-surface-variant">
            <Settings size={20} />
          </button>
          <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-primary-fixed ml-2">
            <img 
              src="https://picsum.photos/seed/profile/100" 
              alt="User profile" 
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    </header>
  );
};

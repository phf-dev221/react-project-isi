import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, User, Bookmark, BookOpen, Plus, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from './Button';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const Sidebar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const navItems = [
    { icon: <LayoutDashboard size={20} />, label: 'Dashboard', path: '/' },
    { icon: <Users size={20} />, label: 'Friends', path: '/friends' },
    { icon: <User size={20} />, label: 'Profile', path: '/profile' }
    // { icon: <Bookmark size={20} />, label: 'Bookmarks', path: '/bookmarks' },
  ];

  return (
    <aside className="fixed left-0 top-0 h-screen w-64 z-40 bg-surface-container-low/50 backdrop-blur-2xl border-r border-outline-variant/30 flex flex-col pt-20 pb-8 px-4 gap-2">
      <div className="flex flex-col items-center mb-8 px-4 text-center">
        <div className="w-20 h-20 rounded-3xl overflow-hidden shadow-xl mb-3 border-4 border-white group hover:scale-105 transition-transform duration-500">
          <img 
            src={user?.avatar || 'https://picsum.photos/seed/user/200'} 
            alt={user?.name || 'User'} 
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
        <h2 className="text-xl font-black text-primary font-headline line-clamp-1">{user?.name}</h2>
        <p className="text-xs font-bold text-secondary uppercase tracking-widest">Creator</p>
      </div>

      <nav className="flex-1 space-y-2">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => cn(
              'flex items-center gap-3 px-6 py-3 rounded-2xl transition-all duration-300 font-headline text-sm font-bold uppercase tracking-widest',
              isActive 
                ? 'bg-primary text-on-primary shadow-lg shadow-primary/20' 
                : 'text-primary hover:bg-secondary/5 hover:text-secondary hover:translate-x-1'
            )}
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-3">
        <Button 
          className="w-full shadow-lg shadow-primary/20" 
          size="lg"
          onClick={() => navigate('/editor')}
        >
          <Plus size={20} className="mr-2" />
          Create Post
        </Button>
        
        <button 
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 py-3 text-xs font-bold text-secondary uppercase tracking-widest hover:text-primary transition-colors"
        >
          <LogOut size={16} />
          Sign Out
        </button>
      </div>
    </aside>
  );
};

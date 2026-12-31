import React from 'react';
import { useThemeStore } from '../../store/themeStore';

export default function PatientDashboardBackground() {
  const { theme } = useThemeStore();
  const isDark = theme.startsWith('dark');

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-colors duration-300">
      {isDark ? (
        // Clean Deep Spruce & Sage Dark Theme Background
        <div className="w-full h-full bg-[#0E181A]">
          <div
            className="absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage: `radial-gradient(#68B2A0 1px, transparent 1px)`,
              backgroundSize: '24px 24px'
            }}
          />
          <div className="absolute top-0 right-1/4 w-[650px] h-[650px] bg-[#2C6975]/15 rounded-full blur-[140px]" />
          <div className="absolute bottom-0 left-1/3 w-[550px] h-[550px] bg-[#68B2A0]/10 rounded-full blur-[140px]" />
        </div>
      ) : (
        // Soothing Sage & Mint Light Theme Background
        <div className="w-full h-full bg-[#F6FAF7]">
          <div
            className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage: `radial-gradient(#2C6975 1px, transparent 1px)`,
              backgroundSize: '24px 24px'
            }}
          />
          <div className="absolute top-0 right-1/4 w-[650px] h-[650px] bg-[#E0ECDE]/80 rounded-full blur-[120px]" />
          <div className="absolute bottom-0 left-1/3 w-[550px] h-[550px] bg-[#CDE0C9]/40 rounded-full blur-[140px]" />
        </div>
      )}
    </div>
  );
}

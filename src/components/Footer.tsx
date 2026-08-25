import React from 'react';
import { motion } from 'motion/react';

export default function Footer() {
  return (
    <footer className="w-full py-8 flex flex-col items-center justify-center gap-2 mt-auto">
      <p className="text-[10px] tracking-[0.2em] font-sans font-bold text-white/30 uppercase">
        DESENVOLVIDO POR
      </p>
      <a 
        href="https://www.easybyzcreator.com" 
        target="_blank" 
        rel="noopener noreferrer"
        className="group block"
      >
        <motion.div 
          className="h-32 w-52"
          style={{
            backgroundColor: '#433232',
            WebkitMaskImage: 'url(https://i.ibb.co/Kj1CTDrD/patitour-2026-04-11-T125246-010.png)',
            maskImage: 'url(https://i.ibb.co/Kj1CTDrD/patitour-2026-04-11-T125246-010.png)',
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
          }}
          initial={{ 
            opacity: 0.6,
            scale: 0.95
          }}
          whileHover={{ 
            opacity: 1,
            scale: 1.05
          }}
          whileTap={{ scale: 0.95 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </a>
    </footer>
  );
}

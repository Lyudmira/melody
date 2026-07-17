'use client';

import { CSSProperties, ReactNode, useLayoutEffect, useRef } from 'react';

type LoginScaleProperties = CSSProperties & {
  '--intro-gradient-stop': string;
  '--intro-left': string;
  '--intro-scale': string;
  '--intro-top': string;
};

const initialScaleProperties: LoginScaleProperties = {
  '--intro-gradient-stop': '37.5%',
  '--intro-left': '80px',
  '--intro-scale': '1',
  '--intro-top': '50px',
};

export default function LoginShell({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const updateScale = () => {
      const root = rootRef.current;
      if (!root) return;

      const { height, width } = root.getBoundingClientRect();
      const compact = width / height <= 5 / 4;
      const scale = compact
        ? Math.min(height / 1200, (width - 24) / 580)
        : Math.min(width / 1500, height / 1000);

      root.style.setProperty('--intro-scale', String(scale));
      root.style.setProperty('--intro-left', `${80 * scale}px`);
      root.style.setProperty('--intro-top', `${50 * scale}px`);
      root.style.setProperty('--intro-gradient-stop', `${37.5 * scale}%`);
    };

    updateScale();
    window.addEventListener('resize', updateScale);
    window.visualViewport?.addEventListener('resize', updateScale);

    return () => {
      window.removeEventListener('resize', updateScale);
      window.visualViewport?.removeEventListener('resize', updateScale);
    };
  }, []);

  return <main className="login dark publicLoginTheme" ref={rootRef} style={initialScaleProperties}>{children}</main>;
}

import React from 'react';

import logoAsset from '@/assets/icons/workzy-icon-logo.png';
import { cn } from '@/lib/utils';

interface AppLoaderProps {
  message?: string;
  variant?: 'page' | 'inline';
  className?: string;
}

const AppLoader: React.FC<AppLoaderProps> = ({ message, variant = 'page', className }) => {
  const isInline = variant === 'inline';
  const size = isInline ? 48 : 96;

  return (
    <div
      className={cn(
        'flex w-full flex-col items-center justify-center px-4 text-center select-none',
        isInline ? 'py-8' : 'min-h-[calc(100vh-4rem)] flex-1 bg-background',
        className
      )}
    >
      <div
        className={cn(
          'wz-loader-fade inline-flex flex-col items-center',
          isInline ? 'gap-3.5' : 'gap-6.75'
        )}
      >
        <div
          className={cn('wz-logo-breathe aspect-256/244', isInline ? 'w-12' : 'w-24')}
          aria-hidden="true"
        >
          <img
            src={logoAsset}
            alt=""
            width={size}
            height={Math.round((size * 244) / 256)}
            decoding="async"
            loading="eager"
            className="block h-full w-full object-contain"
          />
          <span
            className="wz-logo-mask"
            style={{
              WebkitMaskImage: `url(${logoAsset})`,
              maskImage: `url(${logoAsset})`,
            }}
          >
            <span className="wz-logo-sheen" />
          </span>
        </div>

        <progress
          aria-label={message || 'Loading'}
          className={cn('wz-progress h-1', isInline ? 'w-12' : 'w-24')}
        />

        {message && (
          <p
            role="status"
            aria-live="polite"
            className={cn('font-medium text-muted-foreground', isInline ? 'text-xs' : 'text-sm')}
          >
            {message}
          </p>
        )}
      </div>
    </div>
  );
};

export default AppLoader;

import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, right }) => (
  <div className="flex items-center justify-between">
    <div>
      <h1 className="text-3xl font-black tracking-tight">{title}</h1>
      {subtitle && (
        <p className="text-sm text-gray-500 dark:text-gray-400 font-medium mt-2">{subtitle}</p>
      )}
    </div>
    {right && <div>{right}</div>}
  </div>
);

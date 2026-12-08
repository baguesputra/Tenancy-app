import { Link } from '@inertiajs/react';
import { IconDoor, IconLayers, IconMap } from '@/Components/Icons';

const TABS = [
    { key: 'units', label: 'Daftar Unit', href: '/units', icon: IconDoor },
    { key: 'floor-plans', label: 'Denah Lantai', href: '/floor-plans', icon: IconMap },
    { key: 'groups', label: 'Area Gabungan', href: '/unit-groups', icon: IconLayers },
];

export default function UnitHubTabs({ active = 'units', className = 'mb-4' }) {
    return (
        <nav aria-label="Navigasi Unit dan Denah" className={className}>
            <div className="flex items-center gap-1 border-b border-[#E4E4E7] overflow-x-auto no-scrollbar">
                {TABS.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = active === tab.key;

                    return (
                        <Link
                            key={tab.key}
                            href={tab.href}
                            aria-current={isActive ? 'page' : undefined}
                            className={`relative -mb-px inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                isActive
                                    ? 'border-[#1B365D] font-semibold text-[#1B365D]'
                                    : 'border-transparent font-medium text-slate-500 hover:border-[#D4D4D8] hover:text-slate-900'
                            }`}
                        >
                            <Icon className={`h-4 w-4 ${isActive ? 'text-[#1B365D]' : 'text-slate-400'}`} aria-hidden="true" />
                            <span>{tab.label}</span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}

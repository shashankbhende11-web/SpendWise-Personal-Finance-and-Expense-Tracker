export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'indigo',
  trend,
}) {
  const toneStyles = {
    indigo: {
      iconBg: 'bg-indigo-50 text-indigo-600',
      badge: 'bg-indigo-50 text-indigo-700',
    },
    emerald: {
      iconBg: 'bg-emerald-50 text-emerald-600',
      badge: 'bg-emerald-50 text-emerald-700',
    },
    rose: {
      iconBg: 'bg-rose-50 text-rose-600',
      badge: 'bg-rose-50 text-rose-700',
    },
    sky: {
      iconBg: 'bg-sky-50 text-sky-600',
      badge: 'bg-sky-50 text-sky-700',
    },
  }

  const styles = toneStyles[tone] || toneStyles.indigo

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="font-display mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {value}
          </p>
        </div>
        {Icon && (
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${styles.iconBg}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      {(subtitle || trend) && (
        <div className="mt-4 flex items-center gap-2 text-xs">
          {trend && (
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 font-semibold ${styles.badge}`}>
              {trend}
            </span>
          )}
          {subtitle && <span className="text-slate-500">{subtitle}</span>}
        </div>
      )}
    </div>
  )
}

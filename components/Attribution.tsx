import brand from '@/data/brand.json';
/** Uses official artwork only. Until the files are added, the text stands alone. */
export function Attribution({ service }: { service: 'food' | 'instamart' }) {
  const logo: string | null = service === 'food' ? brand.swiggyLogo : brand.instamartLogo;
  const name = service === 'food' ? 'Swiggy' : 'Instamart';
  return (
    <p className="flex items-center gap-2 text-xs text-muted">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo && <img src={logo} alt={`${name} logo`} width={20} height={20} />}
      Powered by {name}
    </p>
  );
}

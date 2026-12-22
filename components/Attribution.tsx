import brand from '@/data/brand.json';
/** Official artwork, compact size from Swiggy's brand guidelines: 24 px logo, 14 px text, 8 px gap and clear space. */
export function Attribution({ service }: { service: 'food' | 'instamart' }) {
  return (
    <p className="my-1 flex items-center gap-2 p-2 pl-0 text-sm font-medium text-ink">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={service === 'food' ? brand.swiggyLogo : brand.instamartLogo} alt="" width={24} height={24} className="rounded-[20%]" />
      Powered by {service === 'food' ? 'Swiggy' : 'Instamart'}
    </p>
  );
}

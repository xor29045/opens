import type { ProfileCard } from './types';
import { Roses } from '../../components/Rose';
import { useT } from '../../i18n/useT';

// Same markup and styles (.os-card in styles/global.css) as the server-rendered
// card of the home page, so both catalogues look identical.
export default function ProfileCardView({ card }: { card: ProfileCard }) {
  const t = useT();
  const place = card.establishment.city?.name ?? card.establishment.region?.name;
  return (
    <a className="os-card" href={`/profils/${card.slug}`}>
      <div className="os-card__media">
        {card.photo_url && <img src={card.photo_url} alt="" loading="lazy" decoding="async" />}
      </div>
      {card.price_from_cents != null && <span className="os-card__badge">{t('common.priceFromPrefix')} <Roses cents={card.price_from_cents} /></span>}
      <div className="os-card__body">
        <h3 className="os-card__name">
          {card.display_name}
        </h3>
        <p className="os-card__meta">
          {[card.establishment.display_name, place].filter(Boolean).join(' · ')}
        </p>
        {card.headline && <p className="os-card__headline">{card.headline}</p>}
      </div>
    </a>
  );
}

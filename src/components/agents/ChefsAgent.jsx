import { Crown, UserRound } from 'lucide-react';
import { getEmployeeInitials, getEmployeePhotoUrl } from '../../utils/employee';
import PersonPhoto from './PersonPhoto';
import LienAgent from './LienAgent';

const FONCTION = {
  DIVISION: 'Chef de division',
  SERVICE: 'Chef de service',
  DIRECTION: 'Directeur',
};

/** « Dirige : Division du Contentieux », d'après ce que l'API dit que l'agent dirige. */
function libelleDirige(dirige) {
  const premier = Array.isArray(dirige) ? dirige[0] : null;
  return premier ? `Dirige : ${premier.structure}` : '';
}

/**
 * Les supérieurs d'un agent, du plus proche au plus haut : chef de sa division,
 * chef de son service, directeur. Un poste de chef sans titulaire est dit libre.
 */
export default function ChefsAgent({ chefs, dirige, titre = 'Ses supérieurs' }) {
  const liste = Array.isArray(chefs) ? chefs : [];
  const dirigeTexte = libelleDirige(dirige);
  if (liste.length === 0 && !dirigeTexte) return null;

  return (
    <section className="chefs-agent" aria-label={titre}>
      <div className="chefs-agent-tete">
        <h3>{titre}</h3>
        {dirigeTexte && (
          <span className="chefs-agent-dirige"><Crown size={13} aria-hidden="true" /> {dirigeTexte}</span>
        )}
      </div>
      {liste.length > 0 ? (
        <ol className="chefs-agent-liste">
          {liste.map((chef) => {
            const nom = [chef.prenom, chef.nom].filter(Boolean).join(' ');
            return (
              <li key={`${chef.niveau}-${chef.structure_id}`} className={`chefs-agent-ligne is-${String(chef.niveau).toLowerCase()}`}>
                {/* Le visage ou les initiales, puis la fonction et la personne. */}
                <span className={`chefs-agent-visage${chef.employe_id ? '' : ' is-vide'}`} aria-hidden="true">
                  {chef.employe_id
                    ? <PersonPhoto src={getEmployeePhotoUrl(chef.photo)} alt="" initials={getEmployeeInitials(chef)} />
                    : <UserRound size={14} />}
                </span>
                <span className="chefs-agent-fonction" title={chef.structure}>
                  <small>{FONCTION[chef.niveau] || chef.poste}</small>
                  {chef.employe_id
                    ? <LienAgent id={chef.employe_id} nom={nom} photo={chef.photo} variante="texte" />
                    : <span className="chefs-agent-libre">Poste libre</span>}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="chefs-agent-vide">Aucun supérieur au-dessus de ce poste.</p>
      )}
    </section>
  );
}

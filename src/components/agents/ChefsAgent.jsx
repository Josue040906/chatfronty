import { Crown } from 'lucide-react';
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
                <span className="chefs-agent-fonction">
                  <strong>{FONCTION[chef.niveau] || chef.poste}</strong>
                  <small>{chef.structure}</small>
                </span>
                {chef.employe_id
                  ? <LienAgent id={chef.employe_id} nom={nom} photo={chef.photo} />
                  : <span className="chefs-agent-libre">Poste libre</span>}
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

import { DoorOpen, Hourglass, Palmtree } from 'lucide-react';
import { formatJour } from '../../utils/documentCycle';

const MOTIFS = {
  DEMISSION: 'démission',
  FIN_CONTRAT: 'fin de contrat',
  DETACHEMENT: 'détachement',
  DISPONIBILITE: 'mise en disponibilité',
  LICENCIEMENT: 'licenciement',
  DECES: 'décès',
};

/** « En congé jusqu'au … », « À la retraite depuis le … » ou « Parti le … (démission) », sinon rien. */
export default function AgentPresence({ agent }) {
  if (agent?.date_retraite) {
    return (
      <span className="agent-presence is-retraite">
        <Hourglass size={13} aria-hidden="true" />
        À la retraite depuis le {formatJour(agent.date_retraite)}
      </span>
    );
  }
  if (agent?.date_depart) {
    return (
      <span className="agent-presence is-retraite">
        <DoorOpen size={13} aria-hidden="true" />
        Parti le {formatJour(agent.date_depart)}
        {MOTIFS[agent.motif_depart] ? ` (${MOTIFS[agent.motif_depart]})` : ''}
      </span>
    );
  }
  if (agent?.en_conge_jusquau) {
    return (
      <span className="agent-presence is-conge">
        <Palmtree size={13} aria-hidden="true" />
        En congé jusqu’au {formatJour(agent.en_conge_jusquau)}
      </span>
    );
  }
  return null;
}

import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { getAFaire } from '../../api/aFaire';
import { getTodoItems } from './assistant-actions';
import { libelleCourt, rangerPointDuJour } from '../../utils/pointDuJour';

/**
 * « Le point du jour » de Band'IAkam : lu directement dans l'API RH, sans appel
 * au modèle. Rangé comme sur l'accueil (à traiter, à surveiller, à venir), une
 * ligne courte par sujet. Rien n'est affiché tant qu'il n'y a rien à faire, ni si
 * la lecture échoue : l'accueil reste utilisable.
 */
export default function AssistantTodo({ onOpen, disabled }) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    getAFaire(controller.signal)
      .then((elements) => setItems(getTodoItems(elements)))
      .catch(() => setItems([]));
    return () => controller.abort();
  }, []);

  if (items.length === 0) {
    return null;
  }
  const { groupes, rappels } = rangerPointDuJour(items);

  return (
    <section className="assistant-todo" aria-label="Le point du jour">
      <p className="assistant-todo-title">
        <span>Le point du jour</span>
        <span className="assistant-todo-date">
          {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </span>
      </p>
      {groupes.map((groupe) => (
        <div key={groupe.id} className={`assistant-todo-groupe is-${groupe.id}`}>
          <p className="assistant-todo-groupe-titre">{groupe.titre}</p>
          <ul>
            {groupe.items.map((item) => (
              <li key={item.code || item.label}>
                <button type="button" disabled={disabled} onClick={() => onOpen(item.route)} title={item.label}>
                  <span className="assistant-todo-count">{item.count}</span>
                  <span className="assistant-todo-label">{libelleCourt(item)}</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {rappels.map((item) => (
        <button key={item.code} type="button" className="assistant-todo-rappel" disabled={disabled}
          onClick={() => onOpen(item.route)}>
          <strong>{item.count}</strong> {item.label.charAt(0).toLowerCase() + item.label.slice(1)}
        </button>
      ))}
    </section>
  );
}

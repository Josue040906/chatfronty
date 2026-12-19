import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { getParcoursGrades } from '../../api/parcours';
import { TYPES_EMPLOI } from '../../utils/typeEmploi';

/**
 * Le filtre par type d'emploi, puis par grade : chaque pastille ouvre la liste des
 * grades de ce type (dans l'ordre de la carrière), avec le nombre d'agents de chacun.
 * La structure (direction, service, division) se consulte dans l'organigramme.
 */
// La première ligne de chaque menu : tout le type d'emploi, sans choisir de grade.
const TOUS = {
  Fonctionnaire: 'Tous les fonctionnaires',
  'Agent contractuel': 'Tous les agents contractuels',
  Stagiaire: 'Tous les stagiaires',
};

const PLURIEL = { Fonctionnaire: 'Fonctionnaires', 'Agent contractuel': 'Contractuels', Stagiaire: 'Stagiaires' };

export default function FiltreTypeGrade({ agents, type, grade, onChange }) {
  const [grades, setGrades] = useState([]);
  const [ouvert, setOuvert] = useState('');
  const racine = useRef(null);

  useEffect(() => {
    let annule = false;
    getParcoursGrades().then((lignes) => { if (!annule) setGrades(lignes); }).catch(() => {});
    return () => { annule = true; };
  }, []);

  useEffect(() => {
    if (!ouvert) return undefined;
    const dehors = (event) => { if (racine.current && !racine.current.contains(event.target)) setOuvert(''); };
    const echap = (event) => { if (event.key === 'Escape') setOuvert(''); };
    document.addEventListener('mousedown', dehors);
    document.addEventListener('keydown', echap);
    return () => {
      document.removeEventListener('mousedown', dehors);
      document.removeEventListener('keydown', echap);
    };
  }, [ouvert]);

  // Par type : son effectif et ses grades occupés, dans l'ordre du parcours.
  const parType = useMemo(() => {
    const resultat = {};
    TYPES_EMPLOI.forEach((nom) => {
      const agentsDuType = agents.filter((agent) => agent.type_emploi === nom);
      const effectifs = new Map();
      agentsDuType.forEach((agent) => {
        if (agent.grade_code) effectifs.set(agent.grade_code, (effectifs.get(agent.grade_code) || 0) + 1);
      });
      const connus = grades.filter((ligne) => ligne.type_emploi === nom && effectifs.has(ligne.code));
      // Un grade porté par un agent mais absent du référentiel reste proposé, en fin de liste.
      const autres = [...effectifs.keys()].filter((code) => !connus.some((ligne) => ligne.code === code))
        .map((code) => ({ code, libelle: agentsDuType.find((agent) => agent.grade_code === code)?.grade_libelle }));
      resultat[nom] = {
        total: agentsDuType.length,
        grades: [...connus, ...autres].map((ligne) => ({ code: ligne.code, libelle: ligne.libelle, nombre: effectifs.get(ligne.code) })),
      };
    });
    return resultat;
  }, [agents, grades]);

  function choisir(nom, code) {
    onChange({ type: nom, grade: code });
    setOuvert('');
  }

  return (
    <div className="rf-chips agents-types filtre-grade" role="group" aria-label="Type d’emploi et grade" ref={racine}>
      {TYPES_EMPLOI.map((nom) => {
        const actif = type === nom;
        const { total, grades: liste } = parType[nom];
        return (
          <div className="filtre-grade-item" key={nom}>
            <button
              type="button"
              className="rf-chip"
              aria-pressed={actif}
              aria-expanded={ouvert === nom}
              aria-haspopup="listbox"
              onClick={() => setOuvert(ouvert === nom ? '' : nom)}
            >
              {PLURIEL[nom]}
              {actif && grade && <strong className="filtre-grade-choisi">{grade}</strong>}
              <span>{actif && grade ? liste.find((ligne) => ligne.code === grade)?.nombre ?? 0 : total}</span>
              <ChevronDown size={14} aria-hidden="true" className="filtre-grade-chevron" />
            </button>
            {ouvert === nom && (
              <div className="filtre-grade-menu" role="listbox" aria-label={`Grades : ${nom}`}>
                <button
                  type="button"
                  role="option"
                  className="filtre-grade-tous"
                  aria-selected={actif && !grade}
                  onClick={() => choisir(nom, '')}
                >
                  <span className="filtre-grade-libelle">{TOUS[nom]}</span>
                  <span className="filtre-grade-nombre">{total}</span>
                  {actif && !grade && <Check size={14} aria-hidden="true" />}
                </button>
                {liste.map((ligne) => (
                  <button
                    key={ligne.code}
                    type="button"
                    role="option"
                    aria-selected={actif && grade === ligne.code}
                    onClick={() => choisir(nom, ligne.code)}
                  >
                    <span className="filtre-grade-libelle">
                      <code>{ligne.code}</code>
                      {ligne.libelle}
                    </span>
                    <span className="filtre-grade-nombre">{ligne.nombre}</span>
                    {actif && grade === ligne.code && <Check size={14} aria-hidden="true" />}
                  </button>
                ))}
                {liste.length === 0 && <p className="filtre-grade-vide">Aucun grade enregistré pour ce type.</p>}
                {actif && (
                  <button type="button" className="filtre-grade-retirer" onClick={() => choisir('', '')}>
                    Retirer ce filtre
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

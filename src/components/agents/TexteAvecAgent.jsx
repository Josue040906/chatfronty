import LienAgent from './LienAgent';

/**
 * Un texte (notification, message…) où le nom de l'agent concerné devient un
 * lien vers son profil. Si le nom n'apparaît pas dans le texte, le texte reste tel quel.
 * Un nom écrit entre parenthèses perd ses parenthèses : la puce du lien les remplace.
 */
export default function TexteAvecAgent({ texte, agentId, nom, onNavigate }) {
  if (!texte || !agentId || !nom) return texte || null;
  let debut = texte.toLowerCase().indexOf(nom.toLowerCase());
  if (debut < 0) return texte;
  let fin = debut + nom.length;
  const lien = <LienAgent id={agentId} nom={texte.slice(debut, fin)} onNavigate={onNavigate} />;
  // « Demande DOC-1 (Faly RAKOTO) acceptée » → « Demande DOC-1 · [Faly RAKOTO] · acceptée ».
  const entreParentheses = /\(\s*$/.test(texte.slice(0, debut)) && /^\s*\)/.test(texte.slice(fin));
  if (entreParentheses) {
    debut = texte.lastIndexOf('(', debut);
    fin = texte.indexOf(')', fin) + 1;
    return (
      <>
        {texte.slice(0, debut).trimEnd()}
        {' · '}
        {lien}
        {' · '}
        {texte.slice(fin).trimStart()}
      </>
    );
  }
  return (
    <>
      {texte.slice(0, debut)}
      {lien}
      {texte.slice(fin)}
    </>
  );
}

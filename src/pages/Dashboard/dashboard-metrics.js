const UNASSIGNED_LABEL = 'Non renseigné';

export function getEmployeeDistribution(employees, groupBy) {
  const counts = new Map();

  employees.forEach((employee) => {
    const label = groupBy === 'direction'
      ? employee.direction?.trim() || UNASSIGNED_LABEL
      : groupBy === 'division'
        ? employee.division?.trim() || (employee.service ? `${employee.service.trim()} (hors divisions)` : UNASSIGNED_LABEL)
        : employee.service?.trim()
        || employee.code_service?.trim()
        || UNASSIGNED_LABEL;
    counts.set(label, (counts.get(label) || 0) + 1);
  });

  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((first, second) => (
      second.value - first.value || first.label.localeCompare(second.label, 'fr')
    ));
}

export function getPieSlices(items, total) {
  let angle = 0;

  return items.map((item) => {
    const startAngle = angle;
    angle += item.value / total * 360;

    return {
      ...item,
      startAngle,
      endAngle: angle,
    };
  });
}

export function getPieSlicePath(startAngle, endAngle, radius) {
  const point = (angle) => {
    const radians = (angle - 90) * Math.PI / 180;
    return {
      x: radius + radius * Math.cos(radians),
      y: radius + radius * Math.sin(radians),
    };
  };

  const start = point(startAngle);
  const end = point(endAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  return [
    `M ${radius} ${radius}`,
    `L ${start.x} ${start.y}`,
    `A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`,
    'Z',
  ].join(' ');
}

/**
 * Les mouvements de chaque année, de la première à la dernière connue (années
 * vides comprises) : value = agents recrutés cette année-là (et la liste de ces
 * agents, la plus ancienne embauche d'abord), departs = agents partis cette
 * année-là (date de départ enregistrée).
 */
export function getMouvementsParAnnee(employees) {
  const annee = (date) => {
    const valeur = String(date || '').slice(0, 4);
    return /^\d{4}$/.test(valeur) ? Number(valeur) : null;
  };
  const recrutes = new Map();
  const departs = new Map();
  employees.forEach((employee) => {
    const embauche = annee(employee.date_embauche);
    if (embauche !== null) {
      if (!recrutes.has(embauche)) recrutes.set(embauche, []);
      recrutes.get(embauche).push(employee);
    }
    const depart = annee(employee.date_depart);
    if (depart !== null) departs.set(depart, (departs.get(depart) || 0) + 1);
  });
  const annees = [...recrutes.keys(), ...departs.keys()];
  if (annees.length === 0) {
    return [];
  }
  const serie = [];
  for (let an = Math.min(...annees); an <= Math.max(...annees); an += 1) {
    const agents = (recrutes.get(an) || [])
      .slice()
      .sort((a, b) => String(a.date_embauche).localeCompare(String(b.date_embauche)));
    serie.push({ year: String(an), value: agents.length, agents, departs: departs.get(an) || 0 });
  }
  return serie;
}

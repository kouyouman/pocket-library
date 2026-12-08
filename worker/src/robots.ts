/** Small REP matcher for the Work/Episode URLs used by this Worker. */
export function robotsAllows(contents: string, path: string, agent = 'PocketLibrary'): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; value: string }[]; directives: boolean }[] = [];
  let current: typeof groups[number] | undefined;
  for (const raw of contents.split(/\r?\n/)) {
    const line = raw.split('#')[0].trim();
    const i = line.indexOf(':');
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const value = line.slice(i + 1).trim();
    if (key === 'user-agent') {
      if (!current || current.directives) { current = { agents: [], rules: [], directives: false }; groups.push(current); }
      current.agents.push(value.toLowerCase());
    } else if (current && (key === 'allow' || key === 'disallow')) {
      current.directives = true;
      if (value) current.rules.push({ allow: key === 'allow', value });
    }
  }
  let specificity = -1;
  const matches = groups.map(group => ({ group, score: Math.max(-1, ...group.agents.map(value => value === '*' ? 0 : agent.toLowerCase().includes(value) ? value.length : -1)) }));
  for (const match of matches) specificity = Math.max(specificity, match.score);
  let best = -1;
  let allowed = true;
  for (const { group, score } of matches) {
    if (score !== specificity || score < 0) continue;
    for (const rule of group.rules) {
      const end = rule.value.endsWith('$');
      const value = end ? rule.value.slice(0, -1) : rule.value;
      const pattern = '^' + value.split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (end ? '$' : '');
      const length = value.replace(/\*/g, '').length;
      if (new RegExp(pattern).test(path) && (length > best || (length === best && rule.allow))) { best = length; allowed = rule.allow; }
    }
  }
  return allowed;
}

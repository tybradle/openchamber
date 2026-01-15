export const TOOL_DISPLAY_NAMES: Record<string, string> = {
  read: 'Reading files',
  write: 'Writing file',
  edit: 'Editing file',
  bash: 'Running command',
  glob: 'Searching files',
  grep: 'Searching content',
  task: 'Running agent',
  webfetch: 'Fetching URL',
  git: 'Running git',
  ls: 'Listing files',
  search: 'Searching',
  tavily_tavily_search: 'Searching web',
  exa_web_search_exa: 'Searching web',
  github: 'Accessing GitHub',
};

export function getToolDisplayName(toolName: string): string {
  if (!toolName) return 'Working';
  const name = toolName.toLowerCase();
  return TOOL_DISPLAY_NAMES[name] ?? TOOL_DISPLAY_NAMES[name.split('_')[0]] ?? 'Working';
}

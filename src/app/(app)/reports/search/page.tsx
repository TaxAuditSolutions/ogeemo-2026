'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LoaderCircle, Search as SearchIcon, Mic, Square, ChevronRight, X } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { ReportsPageHeader } from '@/components/reports/page-header';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/auth-context';
import { useSpeechToText } from '@/hooks/use-speech-to-text';
import { cn } from '@/lib/utils';
import { getContacts, type Contact } from '@/services/contact-service';
import { getProjects, type Project } from '@/services/project-service';
import { allMenuItems, type MenuItem } from '@/lib/menu-items';
import { getProjectPath } from '@/lib/project-url';

type SearchResult =
  | ({ resultType: 'Menu Item' } & MenuItem)
  | ({ resultType: 'Contact' } & Contact)
  | ({ resultType: 'Project' } & Project);

const ResultIcon = ({ item }: { item: SearchResult }) => {
  switch (item.resultType) {
    case 'Menu Item': {
      const MenuItemIcon = item.icon;
      return MenuItemIcon ? (
        <MenuItemIcon className="h-5 w-5" />
      ) : (
        <OgeemoIcon name="my-menu" className="h-5 w-5" framed={false} />
      );
    }
    case 'Contact':
      return <OgeemoIcon name="contacts-hub" className="h-5 w-5" framed={false} />;
    case 'Project':
      return <OgeemoIcon name="projects" className="h-5 w-5" framed={false} />;
    default:
      return <OgeemoIcon name="advanced-search" className="h-5 w-5" framed={false} />;
  }
};

export default function AdvancedSearchPage() {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [isSearching, setIsSearching] = React.useState(false);
  const [hasSearched, setHasSearched] = React.useState(false);
  const [searchResults, setSearchResults] = React.useState<SearchResult[]>([]);
  const { toast } = useToast();
  const { user } = useAuth();
  const router = useRouter();

  const searchInputRef = React.useRef<HTMLTextAreaElement>(null);
  const baseTextRef = React.useRef('');

  const { isListening, startListening, stopListening, isSupported } = useSpeechToText({
    onTranscript: transcript => {
      const newText = baseTextRef.current ? `${baseTextRef.current} ${transcript}` : transcript;
      setSearchQuery(newText);
    },
  });

  const handleMicClick = () => {
    if (isListening) {
      stopListening();
    } else {
      baseTextRef.current = searchQuery.trim();
      startListening();
      searchInputRef.current?.focus();
    }
  };

  const [searchableData, setSearchableData] = React.useState<SearchResult[]>([]);
  const [isDataLoading, setIsDataLoading] = React.useState(true);

  React.useEffect(() => {
    async function loadData() {
      if (!user) {
        setIsDataLoading(false);
        return;
      }
      try {
        const [contactsData, projectsData] = await Promise.all([
          getContacts(user.uid),
          getProjects(user.uid),
        ]);

        const combinedData: SearchResult[] = [
          ...allMenuItems.map(item => ({ ...item, resultType: 'Menu Item' as const })),
          ...contactsData.map(item => ({ ...item, resultType: 'Contact' as const })),
          ...projectsData.map(item => ({ ...item, resultType: 'Project' as const })),
        ];

        setSearchableData(combinedData);
      } catch (error: any) {
        toast({ variant: 'destructive', title: 'Data Loading Failed', description: error.message });
      } finally {
        setIsDataLoading(false);
      }
    }
    loadData();
  }, [user, toast]);

  const handleSearch = async () => {
    if (isListening) stopListening();

    if (!searchQuery.trim()) {
      toast({ variant: 'destructive', title: 'Please enter a search term.' });
      return;
    }

    setIsSearching(true);
    setHasSearched(true);
    setSearchResults([]);

    await new Promise(resolve => setTimeout(resolve, 100));

    try {
      const searchTerm = searchQuery.toLowerCase().trim();
      const terms = searchTerm.split(/\s+/).filter(Boolean);

      const results = searchableData.filter(item => {
        let searchableText = '';
        if (item.resultType === 'Menu Item') {
          searchableText = `${item.label}`.toLowerCase();
        } else if (item.resultType === 'Contact') {
          searchableText = `${item.name} ${item.email} ${item.businessName || ''}`.toLowerCase();
        } else if (item.resultType === 'Project') {
          searchableText = `${item.name} ${item.description || ''}`.toLowerCase();
        }

        return terms.every(term => searchableText.includes(term));
      });

      setSearchResults(results);

      if (results.length === 0) {
        toast({ title: 'No results', description: 'Your search did not match any workspace items.' });
      }
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Search Failed',
        description: error.message || 'An unexpected error occurred during the search.',
      });
    } finally {
      setIsSearching(false);
    }
  };

  const handleResultClick = (item: SearchResult) => {
    let path = '';
    if (item.resultType === 'Menu Item') {
      const href = (item as any).href;
      path = typeof href === 'string' ? href : href?.pathname || '';
    } else if (item.resultType === 'Contact') {
      path = '/contacts';
    } else if (item.resultType === 'Project') {
      path = getProjectPath(item);
    }

    if (path) {
      router.push(path);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <ReportsPageHeader pageTitle="Global Search" />

      <header className="flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <OgeemoIcon name="advanced-search" className="h-10 w-10" framed={false} />
        </div>
        <div className="space-y-0.5">
          <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
            Global Search
          </h1>
          <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
            Find pages, contacts, and projects across Ogeemo by typing or speaking.
          </p>
        </div>
      </header>

      {/* Search Card */}
      <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3 border-b border-slate-200/75 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
            Search workspace
          </h2>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative">
            <Textarea
              ref={searchInputRef}
              placeholder={isListening ? 'Listening...' : "Search by keyword, e.g. 'invoice', a client name, or a project..."}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSearch();
                }
              }}
              rows={2}
              disabled={isSearching || isDataLoading}
              className={cn(
                'pr-12 rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950 resize-none transition-all text-sm focus-visible:ring-[#0c6b53]/30',
                isListening && 'border-red-500 ring-2 ring-red-500/20'
              )}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                'absolute right-2 top-2 h-8 w-8 rounded-full',
                isListening
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'text-slate-400 hover:text-[#0c6b53] dark:hover:text-emerald-400'
              )}
              onClick={handleMicClick}
              disabled={isSearching || isDataLoading || isSupported === false}
              title={isListening ? 'Stop listening' : 'Search by voice'}
            >
              {isListening ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-4 w-4" />}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Press <kbd className="rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[11px] font-sans">Enter</kbd> to search across menu items, contacts, and projects.
            </p>
            <div className="flex items-center gap-2">
              {searchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    setHasSearched(false);
                  }}
                  className="h-10 rounded-xl text-slate-600 dark:text-slate-300"
                >
                  <X className="mr-1.5 h-4 w-4" />
                  Clear
                </Button>
              )}
              <Button
                onClick={handleSearch}
                disabled={isSearching || isDataLoading}
                className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 font-medium shadow-xs"
              >
                {isSearching || isDataLoading ? (
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <SearchIcon className="mr-2 h-4 w-4" />
                )}
                {isSearching ? 'Searching...' : isDataLoading ? 'Loading workspace...' : 'Search'}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Results Card */}
      {hasSearched && !isSearching && (
        <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-3 border-b border-slate-200/75 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#23433a] dark:text-emerald-200">
              Search Results
            </h2>
            <span className="text-xs text-[#23433a]/75 dark:text-emerald-200/75 tabular-nums">
              {searchResults.length} {searchResults.length === 1 ? 'match' : 'matches'}
            </span>
          </div>

          {searchResults.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800">
                    <TableHead className="w-36 text-xs font-semibold text-slate-600 dark:text-slate-300">Type</TableHead>
                    <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Name / Title</TableHead>
                    <TableHead className="text-xs font-semibold text-slate-600 dark:text-slate-300">Details</TableHead>
                    <TableHead className="w-10">
                      <span className="sr-only">Open</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {searchResults.map((item, index) => {
                    let name = '';
                    let details = '';
                    if (item.resultType === 'Menu Item') {
                      name = item.label;
                      details = `Open ${item.label}`;
                    } else if (item.resultType === 'Contact') {
                      name = item.name;
                      details = item.email || item.businessName || '';
                    } else if (item.resultType === 'Project') {
                      name = item.name;
                      details = item.description || '';
                    }

                    return (
                      <TableRow
                        key={`${item.resultType}-${index}`}
                        onClick={() => handleResultClick(item)}
                        className="group cursor-pointer hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 border-b border-slate-100 dark:border-slate-800/80"
                      >
                        <TableCell>
                          <div className="inline-flex items-center gap-2">
                            <ResultIcon item={item} />
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {item.resultType === 'Menu Item' ? 'Page' : item.resultType}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400 transition-colors">
                          {name}
                        </TableCell>
                        <TableCell className="text-slate-500 dark:text-slate-400 truncate max-w-sm">
                          {details}
                        </TableCell>
                        <TableCell className="text-right">
                          <ChevronRight className="h-4 w-4 text-slate-300 dark:text-slate-600 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-400 transition-colors" />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="py-12 px-6 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No matching items found for &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Try a shorter keyword or check the spelling of the client or project name.
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

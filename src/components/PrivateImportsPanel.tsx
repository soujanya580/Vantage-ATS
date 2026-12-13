'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Folder,
  HardDrive,
  Info,
  Loader2,
  Mail,
  Paperclip,
  Search,
  Upload,
} from 'lucide-react';
import {
  AuthUser,
  ParsedResume,
  UserDriveItem,
  UserGoogleDoc,
  UserInboxEmail,
} from '../types/ats';
import { fetchUserImportsApi, markUserImportApi } from '../lib/storage';
import { getInitials } from '../lib/utils';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';

interface PrivateImportsPanelProps {
  user: AuthUser;
  resume: ParsedResume | null;
  parsingResume: boolean;
  onImportRealFile: (file: File) => Promise<void>;
  onReParseDocText: (text: string, title: string) => Promise<void>;
}

export function PrivateImportsPanel({
  user,
  resume,
  parsingResume,
  onImportRealFile,
  onReParseDocText,
}: PrivateImportsPanelProps) {
  const [sourceTab, setSourceTab] = useState<'email' | 'drive' | 'docs'>('email');
  const [loadingImports, setLoadingImports] = useState(true);

  const [emails, setEmails] = useState<UserInboxEmail[]>([]);
  const [emailTab, setEmailTab] = useState<'All' | 'Primary' | 'Updates'>('All');
  const [emailSearch, setEmailSearch] = useState('');
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);

  const [driveItems, setDriveItems] = useState<UserDriveItem[]>([]);
  const [activeFolder, setActiveFolder] = useState<
    'All' | 'Resumes' | 'Job Search 2026' | 'Certificates'
  >('All');

  const [docs, setDocs] = useState<UserGoogleDoc[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<UserGoogleDoc | null>(null);
  const [previewLabel, setPreviewLabel] = useState<{ title: string; content: string } | null>(null);
  const [pendingImportTarget, setPendingImportTarget] = useState<{
    kind: 'email' | 'drive';
    id: string;
    fileName: string;
  } | null>(null);

  const hiddenFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadImports = useCallback(async () => {
    setLoadingImports(true);
    try {
      const data = await fetchUserImportsApi();
      if (data) {
        setEmails(data.emails);
        setDriveItems(data.drive);
        setDocs(data.docs);
        setSelectedEmailId((prev) => prev || data.emails[0]?.id || null);
      }
    } finally {
      setLoadingImports(false);
    }
  }, []);

  useEffect(() => {
    loadImports();
  }, [loadImports, user.id, resume?.parsedAt]);

  const filteredEmails = useMemo(() => {
    const q = emailSearch.trim().toLowerCase();
    return emails.filter((m) => {
      if (m.userId !== user.id) return false;
      const tabOk = emailTab === 'All' || m.tab === emailTab;
      const qOk =
        !q ||
        m.subject.toLowerCase().includes(q) ||
        m.snippet.toLowerCase().includes(q) ||
        m.fromName.toLowerCase().includes(q);
      return tabOk && qOk;
    });
  }, [emails, emailTab, emailSearch, user.id]);

  const selectedEmail =
    emails.find((m) => m.id === selectedEmailId && m.userId === user.id) ?? null;

  const filteredDrive = useMemo(() => {
    return driveItems.filter(
      (item) => item.userId === user.id && (activeFolder === 'All' || item.folder === activeFolder)
    );
  }, [driveItems, activeFolder, user.id]);

  const triggerRealFileImport = (kind: 'email' | 'drive', id: string, fileName: string) => {
    setPendingImportTarget({ kind, id, fileName });
    hiddenFileInputRef.current?.click();
  };

  const handleFileChosen = async (file: File) => {
    await onImportRealFile(file);
    if (pendingImportTarget?.kind === 'email') {
      const updated = await markUserImportApi('email', pendingImportTarget.id);
      if (updated) {
        setEmails(updated.emails);
      }
    } else if (pendingImportTarget?.kind === 'drive') {
      const updated = await markUserImportApi('drive', pendingImportTarget.id);
      if (updated) {
        setDriveItems(updated.drive);
      }
    }
    setPendingImportTarget(null);
  };

  const handleImportGoogleDoc = async (doc: UserGoogleDoc) => {
    if (!resume) {
      triggerRealFileImport('drive', doc.id, `${doc.title}.pdf`);
      return;
    }
    await onReParseDocText(doc.content, doc.title);
    const updated = await markUserImportApi('doc', doc.id);
    if (updated) {
      setDocs(updated.docs);
    }
  };

  return (
    <div className="space-y-6">
      <input
        ref={hiddenFileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileChosen(f);
          e.target.value = '';
        }}
      />

      {/* Header & Source Switcher */}
      <Card>
        <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              Private Imports ({user.email})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Strictly scoped to your own account ({user.name}). Synced to Convex tables (mail, drive, docs).
            </p>
          </div>

          <Tabs
            value={sourceTab}
            onValueChange={(v) => setSourceTab(v as 'email' | 'drive' | 'docs')}
          >
            <TabsList>
              <TabsTrigger value="email">
                <Mail className="w-3.5 h-3.5" /> Email Inbox
              </TabsTrigger>
              <TabsTrigger value="drive">
                <HardDrive className="w-3.5 h-3.5" /> Google Drive
              </TabsTrigger>
              <TabsTrigger value="docs">
                <FileText className="w-3.5 h-3.5" /> Google Docs
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardContent>
      </Card>

      {loadingImports && emails.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading your private workspace sources...
          </CardContent>
        </Card>
      ) : (
        <>
          {/* 1. EMAIL IMPORT */}
          {sourceTab === 'email' && (
            <Card className="overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border bg-background/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-foreground font-medium">
                  <Mail className="w-4 h-4 text-primary" />
                  <span>Mailbox: {user.email}</span>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      type="text"
                      value={emailSearch}
                      onChange={(e) => setEmailSearch(e.target.value)}
                      placeholder="Search your mail..."
                      className="h-8 pl-8 text-xs bg-secondary/50"
                    />
                  </div>
                  <Tabs
                    value={emailTab}
                    onValueChange={(v) => setEmailTab(v as 'All' | 'Primary' | 'Updates')}
                  >
                    <TabsList className="h-8">
                      <TabsTrigger value="All" className="text-xs px-2.5 py-1">
                        All
                      </TabsTrigger>
                      <TabsTrigger value="Primary" className="text-xs px-2.5 py-1">
                        Primary
                      </TabsTrigger>
                      <TabsTrigger value="Updates" className="text-xs px-2.5 py-1">
                        Updates
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
                <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-border divide-y divide-border/60">
                  {filteredEmails.map((mail) => (
                    <button
                      key={mail.id}
                      type="button"
                      onClick={() => setSelectedEmailId(mail.id)}
                      className={`w-full text-left p-4 transition-colors flex items-start gap-3 cursor-pointer ${
                        selectedEmailId === mail.id ? 'bg-secondary' : 'hover:bg-secondary/50'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-full bg-primary/30 border border-primary/40 text-xs font-semibold text-foreground flex items-center justify-center shrink-0">
                        {getInitials(mail.fromName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {mail.fromName}
                          </span>
                          <span className="text-[11px] text-muted-foreground shrink-0">
                            {mail.time}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <p className="text-xs font-medium text-slate-200 truncate">
                            {mail.subject}
                          </p>
                          {mail.hasAttachment && (
                            <Paperclip className="w-3 h-3 text-primary shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                          {mail.snippet}
                        </p>
                        {mail.imported && (
                          <Badge variant="success" className="mt-1.5 text-[10px]">
                            <CheckCircle2 className="w-3 h-3" /> Imported
                          </Badge>
                        )}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="lg:col-span-7 p-6 flex flex-col justify-between space-y-5">
                  {selectedEmail ? (
                    <div className="space-y-5">
                      <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-foreground">
                              {selectedEmail.subject}
                            </h3>
                            {selectedEmail.imported && (
                              <Badge variant="success">Imported</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">
                            From: <span className="text-foreground">{selectedEmail.fromName}</span>{' '}
                            &lt;{selectedEmail.fromEmail}&gt; · {selectedEmail.time}
                          </p>
                        </div>
                      </div>

                      <pre className="text-sm text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                        {selectedEmail.body}
                      </pre>

                      {selectedEmail.hasAttachment && selectedEmail.attachment ? (
                        <div className="bg-background/70 border border-border rounded-xl p-4 space-y-3">
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Paperclip className="w-4 h-4 text-primary shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-foreground truncate">
                                  {selectedEmail.attachment.fileName}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {selectedEmail.attachment.fileType.toUpperCase()} ·{' '}
                                  {selectedEmail.attachment.sizeLabel}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  setPreviewLabel({
                                    title: selectedEmail.attachment!.fileName,
                                    content:
                                      resume?.rawText ||
                                      `Attachment: ${selectedEmail.attachment!.fileName}\nOwner: ${user.name} (${user.email})\n\nSelect your real resume file via "Import to ATS" to parse and inspect its full extracted text.`,
                                  })
                                }
                              >
                                <Eye className="w-3.5 h-3.5" /> Preview
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                disabled={parsingResume}
                                onClick={() =>
                                  triggerRealFileImport(
                                    'email',
                                    selectedEmail.id,
                                    selectedEmail.attachment!.fileName
                                  )
                                }
                                className="bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
                              >
                                {parsingResume ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Upload className="w-3.5 h-3.5" />
                                )}
                                Import to ATS
                              </Button>
                            </div>
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            Select your local PDF/DOCX file to run the real browser parser and AI pipeline—no fake resume data is ever substituted.
                          </p>
                        </div>
                      ) : (
                        <div className="bg-background/50 border border-border rounded-xl p-4 flex items-center gap-2.5 text-xs text-muted-foreground">
                          <Info className="w-4 h-4 text-primary shrink-0" />
                          <span>No resume attachment in this email.</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">Select an email to read.</div>
                  )}
                </div>
              </div>
            </Card>
          )}

          {/* 2. GOOGLE DRIVE IMPORT */}
          {sourceTab === 'drive' && (
            <Card>
              <CardContent className="p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {(['All', 'Resumes', 'Job Search 2026', 'Certificates'] as const).map(
                      (folder) => (
                        <Button
                          key={folder}
                          type="button"
                          variant={activeFolder === folder ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setActiveFolder(folder)}
                        >
                          <Folder className="w-3.5 h-3.5" />
                          {folder}
                        </Button>
                      )
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">Owner: me ({user.email})</span>
                </div>

                <div className="border border-border rounded-xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-background">
                      <TableRow>
                        <TableHead>File Name</TableHead>
                        <TableHead>Folder</TableHead>
                        <TableHead>Owner</TableHead>
                        <TableHead>Last Modified</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredDrive.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium text-foreground">
                            <div className="flex items-center gap-2">
                              <FileText className="w-4 h-4 text-primary" />
                              <span>{item.name}</span>
                              {item.imported && (
                                <Badge variant="success" className="text-[10px]">
                                  Imported
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{item.folder}</TableCell>
                          <TableCell className="text-muted-foreground">{item.owner}</TableCell>
                          <TableCell className="text-muted-foreground">{item.modifiedAt}</TableCell>
                          <TableCell className="text-right">
                            {item.importable ? (
                              <Button
                                type="button"
                                size="sm"
                                disabled={parsingResume}
                                onClick={() => triggerRealFileImport('drive', item.id, item.name)}
                                className="bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
                              >
                                Import to ATS
                              </Button>
                            ) : (
                              <span className="text-muted-foreground">Not a resume file</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* 3. GOOGLE DOCS IMPORT */}
          {sourceTab === 'docs' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-3">
                {docs.map((doc) => (
                  <Card
                    key={doc.id}
                    onClick={() => setSelectedDoc(doc)}
                    className={`p-4 transition-all cursor-pointer ${
                      selectedDoc?.id === doc.id
                        ? 'bg-secondary border-primary'
                        : 'hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">{doc.title}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Owner: {doc.owner} · {doc.updatedAt}
                        </p>
                      </div>
                      {doc.imported && <Badge variant="success">Imported</Badge>}
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDoc(doc);
                        }}
                      >
                        Preview
                      </Button>
                      {doc.importable && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={parsingResume}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleImportGoogleDoc(doc);
                          }}
                          className="bg-gradient-to-r from-[#14b8a6] to-[#2dd4bf] text-[#042f2e]"
                        >
                          Import to ATS
                        </Button>
                      )}
                    </div>
                  </Card>
                ))}
              </div>

              <div className="lg:col-span-7 bg-white text-slate-900 rounded-2xl p-6 shadow-xl min-h-[340px]">
                {selectedDoc || docs[0] ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                      <h4 className="font-bold text-slate-900">
                        {(selectedDoc || docs[0]).title}
                      </h4>
                      <span className="text-xs text-slate-500">Paper Preview · Owner: me</span>
                    </div>
                    <pre className="text-xs font-sans text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {(selectedDoc || docs[0]).content}
                    </pre>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </>
      )}

      {/* Preview Dialog */}
      <Dialog open={Boolean(previewLabel)} onOpenChange={(open) => !open && setPreviewLabel(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{previewLabel?.title}</DialogTitle>
          </DialogHeader>
          <pre className="bg-background border border-border rounded-xl p-4 text-xs font-mono text-slate-200 whitespace-pre-wrap max-h-96 overflow-y-auto">
            {previewLabel?.content}
          </pre>
        </DialogContent>
      </Dialog>
    </div>
  );
}

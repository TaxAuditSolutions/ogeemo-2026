import { loadKnowledgeDocuments } from '@/ai/knowledge-base/source-documents';
import { KnowledgeBaseView, type PublicKnowledgeArticle } from '@/components/knowledge-base/knowledge-base-view';

export default function KnowledgeBasePage() {
  const articles: PublicKnowledgeArticle[] = loadKnowledgeDocuments().map((doc) => ({
    id: doc.id,
    module: doc.module,
    title: doc.title,
    routes: doc.routes,
    intents: doc.intents,
    keywords: doc.keywords,
    audiences: doc.audiences,
    content: doc.content,
  }));

  return <KnowledgeBaseView articles={articles} />;
}

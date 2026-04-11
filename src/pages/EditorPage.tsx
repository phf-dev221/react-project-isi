import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Send, Image as ImageIcon, X, Bold, Italic, List, Link as LinkIcon, Eye, Save, Sparkles, FileUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, auth } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc, setDoc } from 'firebase/firestore';
import { Layout } from '../components/Layout';
import { Button } from '../components/Button';
import ReactMarkdown from 'react-markdown';
import { useNavigate, useParams } from 'react-router-dom';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { GoogleGenAI } from '@google/genai';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map((provider) => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const EditorPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { postId } = useParams<{ postId: string }>();
  const isEditMode = Boolean(postId);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [image, setImage] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [allowComments, setAllowComments] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAILoading, setIsAILoading] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [likesCount, setLikesCount] = useState(0);
  const [commentsCount, setCommentsCount] = useState(0);
  const [createdAt, setCreatedAt] = useState<any>(null);
  const [isLoadingPost, setIsLoadingPost] = useState(false);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isEditMode || !user || !postId) return;

    const loadPost = async () => {
      setIsLoadingPost(true);
      try {
        const snap = await getDoc(doc(db, 'posts', postId));
        if (!snap.exists()) {
          navigate('/profile');
          return;
        }

        const data = snap.data();
        if (data.authorId !== user.id) {
          navigate('/profile');
          return;
        }

        setTitle(data.title || '');
        setContent(data.content || '');
        setImage(data.image || '');
        setIsPrivate(Boolean(data.isPrivate));
        setAllowComments(data.allowComments !== false);
        setSelectedTags(Array.isArray(data.tags) ? data.tags : []);
        setLikesCount(data.likesCount || 0);
        setCommentsCount(data.commentsCount || 0);
        setCreatedAt(data.createdAt || null);
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `posts/${postId}`);
      } finally {
        setIsLoadingPost(false);
      }
    };

    loadPost();
  }, [isEditMode, navigate, postId, user]);

  const applyFormatting = (prefix: string, suffix: string = prefix) => {
    const textarea = textAreaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(start, end);
    const before = text.substring(0, start);
    const after = text.substring(end);

    const newText = before + prefix + selectedText + suffix + after;
    setContent(newText);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, end + prefix.length);
    }, 0);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 800 * 1024) {
      alert("L'image est trop volumineuse (max 800KB).");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleAIAssist = async () => {
    if (isAILoading) return;

    setIsAILoading(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const model = 'gemini-3-flash-preview';

      let prompt = '';
      if (!title && content) {
        prompt = `Generate a compelling and short title for this blog post content: "${content.substring(0, 500)}..."`;
      } else if (title && !content) {
        prompt = `Write a short, engaging blog post (around 150 words) based on this title: "${title}"`;
      } else if (title && content) {
        prompt = `Refine and improve the following blog post to make it more engaging and professional. Title: "${title}" Content: "${content}" Return the refined content only.`;
      } else {
        prompt = 'Give me a creative idea for a blog post title and a short intro.';
      }

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
      });

      const result = response.text;
      if (!result) return;

      if (!title && content) {
        setTitle(result.replace(/^"|"$/g, '').trim());
      } else if (title && !content) {
        setContent(result.trim());
      } else if (title && content) {
        setContent(result.trim());
      } else {
        const lines = result.split('\n');
        if (lines.length > 0) {
          setTitle(lines[0].replace(/^Title: |^"|"$/g, '').trim());
          setContent(lines.slice(1).join('\n').trim());
        }
      }
    } catch (error) {
      console.error('AI Assist error:', error);
    } finally {
      setIsAILoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title || !content) return;

    setIsSubmitting(true);
    try {
      if (isEditMode && postId) {
        await setDoc(doc(db, 'posts', postId), {
          authorId: user.id,
          authorName: user.name,
          authorAvatar: user.avatar,
          title,
          content,
          image: image || null,
          tags: selectedTags,
          isPrivate,
          allowComments,
          likesCount,
          commentsCount,
          createdAt,
        });
      } else {
        await addDoc(collection(db, 'posts'), {
          authorId: user.id,
          authorName: user.name,
          authorAvatar: user.avatar,
          title,
          content,
          image: image || null,
          tags: selectedTags,
          isPrivate,
          allowComments,
          likesCount: 0,
          commentsCount: 0,
          createdAt: serverTimestamp(),
        });
      }

      navigate('/profile');
    } catch (error) {
      handleFirestoreError(error, isEditMode ? OperationType.UPDATE : OperationType.CREATE, 'posts');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-5xl mx-auto pt-24 px-4 pb-20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-4xl font-headline font-black text-primary mb-2">{isEditMode ? 'Edit Post' : 'New Post'}</h1>
            <p className="text-secondary font-bold uppercase tracking-widest text-xs">
              {isEditMode ? 'Update your article' : 'Share your thoughts with the world'}
            </p>
          </div>

          <div className="flex gap-3">
            <Button variant="outline" size="sm" className="px-6" onClick={() => setPreviewMode(!previewMode)}>
              {previewMode ? (
                <span className="flex items-center gap-2"><Save size={18} /> Edit</span>
              ) : (
                <span className="flex items-center gap-2"><Eye size={18} /> Preview</span>
              )}
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="px-8 shadow-lg shadow-primary/20"
              onClick={handleSubmit}
              disabled={isSubmitting || !title || !content || (isEditMode && isLoadingPost)}
            >
              {isSubmitting ? 'Saving...' : <span className="flex items-center gap-2"><Send size={18} /> {isEditMode ? 'Update' : 'Publish'}</span>}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {previewMode ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-surface-container-low rounded-3xl p-10 border border-outline-variant/30 min-h-[600px]">
                {image && <img src={image} alt="Cover" className="w-full h-64 object-cover rounded-2xl mb-8 shadow-lg" />}
                <h1 className="text-5xl font-headline font-black text-primary mb-4 leading-tight">{title || 'Untitled Post'}</h1>
                <p className="text-xs font-bold uppercase tracking-widest text-secondary mb-6">
                  {isPrivate ? 'Private article' : 'Public article'} · {allowComments ? 'Comments enabled' : 'Comments disabled'}
                </p>

                {selectedTags.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-6">
                    {selectedTags.map((tag) => (
                      <span key={tag} className="px-3 py-1 bg-primary/10 text-primary text-xs font-bold uppercase tracking-widest rounded-lg border border-primary/20">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="prose prose-lg max-w-none text-on-surface-variant leading-relaxed">
                  <ReactMarkdown>{content || 'Start writing your post...'}</ReactMarkdown>
                </div>
              </motion.div>
            ) : (
              <div className="bg-surface-container-low rounded-3xl p-8 border border-outline-variant/30 shadow-sm">
                <input
                  type="text"
                  placeholder="Title of your post..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full text-4xl font-headline font-black bg-transparent border-none focus:ring-0 placeholder:text-outline-variant/50 mb-8 text-primary"
                />

                <div className="flex gap-4 mb-6 pb-4 border-b border-outline-variant/20 overflow-x-auto no-scrollbar">
                  <input type="file" id="fileInput" className="hidden" accept="image/*" onChange={handleFileUpload} />
                  <button onClick={() => applyFormatting('**')} className="p-2 hover:bg-surface-container-high rounded-lg text-secondary" title="Gras">
                    <Bold size={20} />
                  </button>
                  <button onClick={() => applyFormatting('*')} className="p-2 hover:bg-surface-container-high rounded-lg text-secondary" title="Italique">
                    <Italic size={20} />
                  </button>
                  <button onClick={() => applyFormatting('\n- ')} className="p-2 hover:bg-surface-container-high rounded-lg text-secondary" title="Liste">
                    <List size={20} />
                  </button>
                  <button onClick={() => applyFormatting('[', '](https://)')} className="p-2 hover:bg-surface-container-high rounded-lg text-secondary" title="Lien">
                    <LinkIcon size={20} />
                  </button>
                  <button onClick={() => document.getElementById('fileInput')?.click()} className="p-2 hover:bg-surface-container-high rounded-lg text-secondary" title="Ajouter une image">
                    <FileUp size={20} />
                  </button>
                  <div className="w-px h-8 bg-outline-variant/20 mx-2" />
                  <button
                    onClick={handleAIAssist}
                    disabled={isAILoading}
                    className={cn(
                      'p-2 hover:bg-surface-container-high rounded-lg text-primary flex items-center gap-2 font-bold text-sm transition-all',
                      isAILoading && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    <Sparkles size={20} className={cn(isAILoading && 'animate-pulse')} />
                    {isAILoading ? 'AI Thinking...' : 'AI Assist'}
                  </button>
                </div>

                <textarea
                  ref={textAreaRef}
                  placeholder="Tell your story..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full h-[500px] bg-transparent border-none focus:ring-0 text-lg text-on-surface-variant leading-relaxed resize-none placeholder:text-outline-variant/50"
                />
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/30 shadow-sm">
              <h3 className="text-sm font-black text-primary uppercase tracking-widest mb-4">Post Settings</h3>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-secondary uppercase tracking-widest mb-2">Visibility</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPrivate(false)}
                      className={cn(
                        'px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-widest border',
                        !isPrivate ? 'bg-primary text-on-primary border-primary' : 'bg-surface-container-high border-outline-variant/30 text-secondary'
                      )}
                    >
                      Public
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPrivate(true)}
                      className={cn(
                        'px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-widest border',
                        isPrivate ? 'bg-primary text-on-primary border-primary' : 'bg-surface-container-high border-outline-variant/30 text-secondary'
                      )}
                    >
                      Private
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-secondary uppercase tracking-widest mb-2">Comments</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAllowComments(true)}
                      className={cn(
                        'px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-widest border',
                        allowComments ? 'bg-primary text-on-primary border-primary' : 'bg-surface-container-high border-outline-variant/30 text-secondary'
                      )}
                    >
                      Allowed
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllowComments(false)}
                      className={cn(
                        'px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-widest border',
                        !allowComments ? 'bg-primary text-on-primary border-primary' : 'bg-surface-container-high border-outline-variant/30 text-secondary'
                      )}
                    >
                      Disabled
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-secondary uppercase tracking-widest mb-2">Cover Image URL</label>
                  <div className="relative group">
                    <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={18} />
                    <input
                      type="text"
                      placeholder="https://..."
                      value={image}
                      onChange={(e) => setImage(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-surface-container-high border border-outline-variant/30 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                </div>

                {image && (
                  <div className="relative rounded-xl overflow-hidden aspect-video shadow-md">
                    <img src={image} alt="Preview" className="w-full h-full object-cover" />
                    <button onClick={() => setImage('')} className="absolute top-2 right-2 p-1 bg-black/50 text-white rounded-lg hover:bg-black/70 transition-colors">
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-secondary uppercase tracking-widest mb-2">Tags</label>
                  <div className="flex flex-wrap gap-2">
                    {['Technology', 'Life', 'Design', 'Travel', 'Art', 'Food'].map((tag) => {
                      const isSelected = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          onClick={() => {
                            if (isSelected) {
                              setSelectedTags(selectedTags.filter((t) => t !== tag));
                            } else {
                              setSelectedTags([...selectedTags, tag]);
                            }
                          }}
                          className={cn(
                            'px-3 py-1 text-xs font-bold rounded-lg transition-all border',
                            isSelected
                              ? 'bg-primary text-on-primary border-primary shadow-md scale-105'
                              : 'bg-surface-container-high text-secondary border-transparent hover:border-secondary/30'
                          )}
                        >
                          #{tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default EditorPage;

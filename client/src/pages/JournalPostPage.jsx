import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getJournalPost } from '../api/journal';
import BookCard from '../components/BookCard';

const KIND_LABELS = {
  essay: 'Essay',
  interview: 'Interview',
  'reading-list': 'Reading list',
  'shop-notes': 'Shop notes',
};

const longDate = (d) => {
  if (!d) return '';
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

const isSafeHref = (href = '') =>
  /^https?:\/\//i.test(href) || (href.startsWith('/') && !href.startsWith('//'));

// Lightweight Markdown inline parser returning React nodes (no raw HTML injection).
const renderInline = (text, keyPrefix) => {
  const tokenRe = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;
    if (token.startsWith('**')) {
      parts.push(<strong key={key} className="font-semibold text-ink">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*')) {
      parts.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`')) {
      parts.push(<code key={key} className="rounded bg-surface px-1.5 py-0.5 text-[0.9em]">{token.slice(1, -1)}</code>);
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const external = /^https?:\/\//i.test(linkMatch[2]);
        parts.push(
          external ? (
            <a
              key={key}
              href={linkMatch[2]}
              target="_blank"
              rel="noreferrer"
              className="text-accent underline underline-offset-4"
            >
              {linkMatch[1]}
            </a>
          ) : (
            <Link key={key} to={linkMatch[2]} className="text-accent underline underline-offset-4">
              {linkMatch[1]}
            </Link>
          )
        );
      } else {
        parts.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
};

// Lightweight block-level Markdown renderer for editorial posts.
const renderBody = (markdown = '') => {
  const blocks = markdown.replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/).filter(Boolean);
  return blocks.map((rawBlock, i) => {
    const block = rawBlock.trim();
    const lines = block.split('\n');

    if (/^---+$/.test(block)) {
      return <hr key={i} className="my-8 border-0 border-t border-divider" />;
    }
    if (block.startsWith('### ')) {
      return (
        <h3 key={i} className="mt-8 mb-3 font-heading text-2xl leading-[1.15] font-normal text-ink">
          {renderInline(block.slice(4).trim(), `h3-${i}`)}
        </h3>
      );
    }
    if (block.startsWith('## ')) {
      return (
        <h2 key={i} className="mt-10 mb-3.5 font-heading text-[28px] leading-[1.12] font-normal text-ink lg:text-[34px]">
          {renderInline(block.slice(3).trim(), `h2-${i}`)}
        </h2>
      );
    }
    if (lines.every((l) => /^>(\s|$)/.test(l.trim()))) {
      const quoteText = lines.map((l) => l.trim().replace(/^>\s?/, '')).join(' ');
      return (
        <blockquote
          key={i}
          className="my-7 border-l-2 border-accent pl-5 font-heading text-xl leading-[1.4] text-ink italic lg:text-2xl"
        >
          {renderInline(quoteText, `q-${i}`)}
        </blockquote>
      );
    }
    if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
      return (
        <ul key={i} className="my-5 flex list-disc flex-col gap-2 pl-5 text-[16px] leading-[1.75] text-ink lg:text-[17px]">
          {lines.map((l, j) => (
            <li key={j}>{renderInline(l.trim().replace(/^[-*]\s+/, ''), `li-${i}-${j}`)}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={i} className="my-5 text-[16px] leading-[1.8] text-ink lg:text-[17px]">
        {renderInline(lines.join(' '), `p-${i}`)}
      </p>
    );
  });
};

const JournalPostPage = () => {
  const { slug } = useParams();
  const [post, setPost] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    setStatus('loading');
    getJournalPost(slug)
      .then((res) => {
        if (!active) return;
        setPost(res.data);
        setStatus('ready');
      })
      .catch((err) => {
        if (!active) return;
        setStatus(err.response?.status === 404 ? 'not-found' : 'error');
      });
    return () => { active = false; };
  }, [slug]);

  if (status === 'not-found' || status === 'error') {
    return (
      <div className="page flex flex-col items-start gap-4 pt-12 pb-16 lg:pt-16">
        <span className="eyebrow tracking-[.16em]">The Journal</span>
        <h1 className="m-0 text-[42px] leading-none font-normal tracking-[-0.025em] lg:text-[64px]">
          {status === 'not-found' ? "We couldn't find that piece." : "Couldn't load this piece right now."}
        </h1>
        <p className="m-0 max-w-[460px] text-muted">
          {status === 'not-found'
            ? 'It may still be in draft or have moved.'
            : 'Please try again in a moment.'}
        </p>
        <Link to="/journal" className="btn btn-secondary">← Back to The Journal</Link>
      </div>
    );
  }

  if (status === 'loading' || !post) {
    return (
      <div className="page pb-16 pt-10 lg:pt-14">
        <div className="mx-auto flex max-w-[740px] flex-col gap-5">
          <div className="h-4 w-32 animate-pulse rounded bg-surface" />
          <div className="h-16 w-5/6 animate-pulse rounded bg-surface" />
          <div className="h-6 w-2/3 animate-pulse rounded bg-surface" />
          <div className="mt-4 aspect-[16/10] animate-pulse rounded bg-surface" />
        </div>
      </div>
    );
  }

  const books = post.books || [];
  const published = longDate(post.publishedAt);

  return (
    <article className="page pb-14 lg:pb-24">
      <header className="mx-auto flex max-w-[780px] flex-col gap-4 border-b border-divider pt-7 pb-7 lg:items-center lg:gap-5 lg:pt-14 lg:pb-10 lg:text-center">
        <Link to="/journal" className="self-start text-sm text-muted no-underline hover:text-accent lg:self-center">
          ← The Journal
        </Link>
        <span className="eyebrow tracking-[.16em]">
          {KIND_LABELS[post.kind] ?? post.kind} · {post.readMinutes} min read
        </span>
        <h1 className="m-0 text-[40px] leading-[1.03] font-normal tracking-[-0.025em] text-balance lg:text-[64px]">
          {post.title}
        </h1>
        {post.dek && (
          <p className="m-0 max-w-[620px] font-heading text-lg leading-[1.45] text-muted italic lg:text-[22px]">
            {post.dek}
          </p>
        )}
        <span className="text-[13px] text-muted italic">
          By {post.author}{published && <> · {published}</>}
        </span>
      </header>

      {post.heroImageUrl && (
        <figure className="mx-auto my-7 max-w-[920px] lg:my-12">
          <div className="overflow-hidden border-[6px] border-surface outline outline-divider">
            <img
              src={post.heroImageUrl}
              alt={post.title}
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
        </figure>
      )}

      <div className="mx-auto max-w-[680px] pt-6 lg:pt-8">
        {post.body ? (
          renderBody(post.body)
        ) : (
          <p className="m-0 py-4 text-muted italic">This piece is still being typeset.</p>
        )}
      </div>

      {books.length > 0 && (
        <section className="mt-12 border-t border-divider pt-9 lg:mt-16 lg:pt-12">
          <div className="mb-7 flex flex-col gap-1.5">
            <span className="eyebrow tracking-[.16em]">On the shelf</span>
            <h2 className="m-0 text-[28px] leading-[1.1] font-normal lg:text-[38px]">
              {post.kind === 'reading-list' ? 'Books on this list' : 'Books mentioned in this piece'}
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-12">
            {books.map((book) => (
              <BookCard key={book._id} book={book} />
            ))}
          </div>
        </section>
      )}

      <div className="mx-auto mt-12 flex max-w-[680px] justify-between border-t border-divider pt-6">
        <Link to="/journal" className="btn btn-secondary">← All Journal pieces</Link>
      </div>
    </article>
  );
};

export default JournalPostPage;

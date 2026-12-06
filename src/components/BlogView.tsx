import React from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Calendar, Clock, ShoppingBag, User } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BLOG_ARTICLES } from '../data/blogData';
import { AdSlot } from './AdSlot';

export const BlogView: React.FC = () => {
  const { selectedBlogSlug, navigate } = useStore();

  const activeArticle = selectedBlogSlug
    ? BLOG_ARTICLES.find((a) => a.slug === selectedBlogSlug) || null
    : null;

  if (activeArticle) {
    const otherArticles = BLOG_ARTICLES.filter((a) => a.slug !== activeArticle.slug).slice(0, 3);

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 pb-24 md:pb-16 space-y-8">
        <a
          href="/blog"
          onClick={(e) => {
            e.preventDefault();
            navigate('blog', { blogSlug: null });
          }}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-zinc-600 hover:text-[#EC4899]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Journal Articles</span>
        </a>

        <article className="bg-white rounded-3xl border border-pink-100 overflow-hidden shadow-xs">
          <div className="aspect-[16/9] max-h-[420px] w-full bg-[#FFF1F2] overflow-hidden">
            <img
              src={activeArticle.coverImage}
              alt={activeArticle.coverAlt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="p-6 sm:p-10 space-y-6">
            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
              <span className="px-2.5 py-1 rounded-lg bg-[#FFF1F2] text-[#EC4899] font-semibold">
                {activeArticle.category}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#9A7210]" />
                {activeArticle.publishedAt}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#EC4899]" />
                {activeArticle.readTime}
              </span>
              <span className="inline-flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-zinc-400" />
                {activeArticle.author}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[#0A0A0A] leading-tight">
              {activeArticle.title}
            </h1>

            <p className="text-base text-zinc-600 font-medium leading-relaxed border-l-4 border-[#EC4899] pl-4">
              {activeArticle.excerpt}
            </p>

            <div className="space-y-6 pt-2">
              {activeArticle.sections.map((section) => (
                <section key={section.heading} className="space-y-2.5">
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0A0A0A]">
                    {section.heading}
                  </h2>
                  {section.paragraphs.map((para, idx) => (
                    <p key={idx} className="text-sm sm:text-base text-zinc-700 leading-relaxed">
                      {para}
                    </p>
                  ))}
                </section>
              ))}
            </div>

            <div className="pt-6 border-t border-pink-100 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#9A7210]">
                  Featured Department
                </p>
                <p className="text-sm font-semibold text-[#0A0A0A]">
                  Explore {activeArticle.relatedCategory}
                </p>
              </div>
              <a
                href="/shop"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('shop', { category: activeArticle.relatedCategory });
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Shop Collection</span>
              </a>
            </div>
          </div>
        </article>

        {/* Reserved ad slot after blog article (hidden until AdSense approval) */}
        <AdSlot slotId="blog-post-end" />

        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#0A0A0A]">
            More From the House of Omotuns Journal
          </h2>
          <div className="grid sm:grid-cols-3 gap-5">
            {otherArticles.map((art) => (
              <a
                key={art.slug}
                href={`/blog/${art.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('blog', { blogSlug: art.slug });
                }}
                className="group bg-white rounded-2xl border border-pink-100 overflow-hidden hover:border-[#D4AF37] transition-all flex flex-col"
              >
                <div className="aspect-[16/10] bg-[#FFF1F2] overflow-hidden">
                  <img
                    src={art.coverImage}
                    alt={art.coverAlt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-[#EC4899]">{art.category}</span>
                    <h3 className="text-sm font-bold text-[#0A0A0A] mt-1 line-clamp-2 group-hover:text-[#EC4899]">
                      {art.title}
                    </h3>
                  </div>
                  <span className="mt-3 text-xs font-semibold text-[#9A7210] inline-flex items-center gap-1">
                    Read Article <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-24 md:pb-16 space-y-10">
      <div className="rounded-3xl bg-gradient-to-br from-[#FCE7F3] via-[#FFF1F2] to-white border border-[#D4AF37]/40 p-6 sm:p-10 text-center max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
          <BookOpen className="w-4 h-4 text-[#EC4899]" />
          <span>House of Omotuns Journal</span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#0A0A0A] mt-2">
          Style Guides, Product Care &amp; Shopping Tips
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-zinc-600 max-w-2xl mx-auto">
          Original buying advice, styling inspiration, accessory maintenance tips, and Nigerian delivery insights written for smart, stylish shoppers.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {BLOG_ARTICLES.map((article) => (
          <article
            key={article.slug}
            className="group bg-white rounded-3xl border border-[#D4AF37]/25 overflow-hidden flex flex-col hover:shadow-md hover:border-[#D4AF37]/60 transition-all"
          >
            <a
              href={`/blog/${article.slug}`}
              onClick={(e) => {
                e.preventDefault();
                navigate('blog', { blogSlug: article.slug });
              }}
              className="aspect-[16/10] bg-[#FFF1F2] overflow-hidden block"
            >
              <img
                src={article.coverImage}
                alt={article.coverAlt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </a>

            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                  <span className="font-semibold text-[#EC4899]">{article.category}</span>
                  <span>{article.readTime}</span>
                </div>
                <h2 className="mt-2 font-display text-xl font-semibold text-[#0A0A0A] leading-snug group-hover:text-[#EC4899] transition-colors">
                  <a
                    href={`/blog/${article.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('blog', { blogSlug: article.slug });
                    }}
                  >
                    {article.title}
                  </a>
                </h2>
                <p className="mt-2 text-xs sm:text-sm text-zinc-600 leading-relaxed line-clamp-3">
                  {article.excerpt}
                </p>
              </div>

              <div className="pt-3 border-t border-pink-100 flex items-center justify-between">
                <span className="text-xs text-zinc-400">{article.publishedAt}</span>
                <a
                  href={`/blog/${article.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('blog', { blogSlug: article.slug });
                  }}
                  className="text-xs font-bold text-[#9A7210] hover:text-[#EC4899] inline-flex items-center gap-1"
                >
                  <span>Read Full Article</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Reserved hidden ad slot at bottom of journal */}
      <AdSlot slotId="blog-post-end" />
    </div>
  );
};

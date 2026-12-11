// `getStaticPaths` y el feed de las rutas del blog, compartidos por el árbol `es` y el `en`
// (las páginas son envoltorios de una línea que fijan el idioma).
import rss from '@astrojs/rss';
import { BLOG_COPY } from './copy.ts';
import { tagSlug } from './lib.ts';
import { collectTags, getBlogPosts, getBlogPostsFor, relatedPosts, type BlogPost, type TagInfo } from './posts.ts';
import type { BlogLocale } from './schema.ts';

export interface PostRouteProps {
  lang: BlogLocale;
  post: BlogPost;
  fallback: boolean;
  counterpartExists: boolean;
  related: BlogPost[];
}

/**
 * Una ruta por slug: la del post en este idioma, o —si sólo existe en el otro— un espejo con
 * el cuerpo original, aviso y `noindex` (así el selector de idioma y los links cruzados no dan 404).
 */
export async function postStaticPaths(lang: BlogLocale) {
  const all = await getBlogPosts();
  const slugs = [...new Set(all.map((p) => p.slug))];
  return slugs.map((slug) => {
    const own = all.find((p) => p.locale === lang && p.slug === slug);
    const other = all.find((p) => p.locale !== lang && p.slug === slug);
    const post = (own ?? other) as BlogPost;
    const props: PostRouteProps = {
      lang,
      post,
      fallback: !own,
      counterpartExists: Boolean(own && other),
      related: relatedPosts(post, all),
    };
    return { params: { slug }, props };
  });
}

export interface TagRouteProps {
  lang: BlogLocale;
  tag: TagInfo;
  tags: TagInfo[];
  posts: BlogPost[];
}

export async function tagStaticPaths(lang: BlogLocale) {
  const posts = await getBlogPostsFor(lang);
  const tags = collectTags(posts);
  return tags.map((tag) => {
    const props: TagRouteProps = {
      lang,
      tag,
      tags,
      posts: posts.filter((p) => p.data.tags.some((t) => tagSlug(t) === tag.slug)),
    };
    return { params: { tag: tag.slug }, props };
  });
}

export async function blogRss(lang: BlogLocale, site: URL | string) {
  const copy = BLOG_COPY[lang];
  const posts = await getBlogPostsFor(lang);
  return rss({
    title: copy.rssTitle,
    description: copy.rssDescription,
    site,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.publishedAt,
      link: post.path,
      categories: [copy.audiences[post.data.audience], ...post.data.tags],
      author: copy.byline,
    })),
    customData: `<language>${lang}</language>`,
    trailingSlash: true,
  });
}

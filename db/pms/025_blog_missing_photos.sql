-- 025: Blog – remove the photos that no longer exist on the old site.
--
-- 51 of the 563 photos in the imported articles were already gone on the old site (404), so
-- the articles showed a broken image. This removes those <img> tags from every language, and
-- gives articles whose cover photo was missing the first photo that is still in the article.
-- Articles left without any photo get a fitting stock photo on the website itself.
-- Safe to run more than once.

do $$
declare
  missing text[] := array[
    'legacy/2020-1024x684.jpg',
    'legacy/35518763312_3b4d74d1d3_3k-1024x683.jpg',
    'legacy/Llengu',
    'legacy/Llengu-es_dEspanya.svg-300x194.png',
    'legacy/Marbella-Puerto-Banus-300x199.jpg',
    'legacy/Marbella-jachthaven-300x169.jpg',
    'legacy/Marbella-jachthaven-Puerto-Banus-300x188.jpg',
    'legacy/Marbella-kustlijn-1024x366.jpg',
    'legacy/Marbella-letters-1024x680.jpg',
    'legacy/Schermafbeelding-2019-04-13-om-18.44.12-1024x702.png',
    'legacy/Spaanse-markt-of-Mercadillo-door-Gold-Estates.jpg',
    'legacy/Spanje-versus-Belgi--prijzen-300x87.png',
    'legacy/afgelegen-huis-1024x761.jpg',
    'legacy/alicante-1-1024x682.jpg',
    'legacy/auto-1024x683.jpg',
    'legacy/bankkaart-1024x683.jpg',
    'legacy/betonnen-muur-Belgische-kust-1024x576.jpg',
    'legacy/caga-tio-1024x685.jpg',
    'legacy/driekoningen-1024x683.jpg',
    'legacy/drinken-1024x768.jpg',
    'legacy/estepona-2-1024x683.jpg',
    'legacy/familie-op-het-strand-1024x683.jpg',
    'legacy/flamingos-1024x576.jpg',
    'legacy/gazpacho-683x1024.jpg',
    'legacy/geld-1024x946.jpg',
    'legacy/guadalest-02-1481236-639x948-202x300.jpg',
    'legacy/hangmat-1024x683.jpg',
    'legacy/hittegolf-1024x681.jpg',
    'legacy/itali--versus-spanje-300x244.png',
    'legacy/koppel-bankkaart-1024x683.jpg',
    'legacy/kosten-Spaans-vastgoed-1024x678.jpg',
    'legacy/ma-ana-300x200.jpeg',
    'legacy/marbella-1024x683.jpg',
    'legacy/mil-palmeras-768x1024.jpg',
    'legacy/mist-in-Veneti--300x183.jpg',
    'legacy/onervaren-makelaar-1024x684.jpg',
    'legacy/oud-huis-683x1024.jpg',
    'legacy/palm-tree-1378247-1920x1440-300x225.jpg',
    'legacy/prijzen-spanje-versus-itali--300x92.png',
    'legacy/restaurant-Spanje-1024x683.jpg',
    'legacy/single-boat-1251293-1920x1440-1024x768.jpg',
    'legacy/ski-n-in-andalusi--300x199.jpg',
    'legacy/slapen-1024x683.jpg',
    'legacy/spanje-wint-van-itali--300x200.jpg',
    'legacy/strandpalmbomentorrevieja.jpg-width-500-height-600-',
    'legacy/toerist-1024x681.jpg',
    'legacy/torrevieja-1024x582.jpg',
    'legacy/valkuilen-van-spaans-vastgoed-1024x684.jpg',
    'legacy/veel-geld-1024x683.jpg',
    'legacy/vliegtuig-1024x768.jpg',
    'legacy/zonneschijn-1024x533.jpg'
  ];
  m text;
begin
  foreach m in array missing loop
    update public.blog_post_translations
    set html = regexp_replace(
      html,
      '<img[^>]*blog-images/' || regexp_replace(m, '([.*+?^${}()|\[\]\\-])', '\\\1', 'g') || '"[^>]*>\s*',
      '',
      'g'
    )
    where strpos(html, 'blog-images/' || m) > 0;
  end loop;

  update public.blog_posts p
  set cover_path = (
    select substring(t.html from 'blog-images/(legacy/[^"?]+)')
    from public.blog_post_translations t
    where t.post_id = p.id and t.html ~ 'blog-images/legacy/'
    order by (t.locale = 'nl-be') desc, (t.locale = 'nl') desc, t.locale
    limit 1
  )
  where p.cover_path = any(missing);
end
$$;

//! Small, transparent, offline-first block lists used by KAZE's Rust request filter.
//! They intentionally block only well-known advertising/tracking hosts, so pages keep
//! working; users can add more domains in Settings → Privacidad.
//!
//! The matcher works on byte slices without allocating so it can run on every
//! WebView2 request without slowing page loads.

pub const AD_DOMAINS: &[&str] = &[
    "2mdn.net",
    "adcash.com",
    "adcolony.com",
    "adform.net",
    "adkernel.com",
    "adnxs.com",
    "adpushup.com",
    "adroll.com",
    "adsafeprotected.com",
    "adservice.google.com",
    "adsrvr.org",
    "adsterra.com",
    "advertising.com",
    "amazon-adsystem.com",
    "applovin.com",
    "atwola.com",
    "bidr.io",
    "bidswitch.net",
    "casalemedia.com",
    "clickadu.com",
    "contextweb.com",
    "criteo.com",
    "criteo.net",
    "districtm.io",
    "doubleclick.net",
    "exoclick.com",
    "googleadservices.com",
    "googlesyndication.com",
    "googletagservices.com",
    "gumgum.com",
    "hilltopads.net",
    "indexww.com",
    "juicyads.com",
    "lijit.com",
    "loopme.me",
    "media.net",
    "mgid.com",
    "moatads.com",
    "openx.net",
    "outbrain.com",
    "popads.net",
    "popcash.net",
    "propellerads.com",
    "pubmatic.com",
    "pubmine.com",
    "revcontent.com",
    "rubiconproject.com",
    "serving-sys.com",
    "sharethrough.com",
    "smartadserver.com",
    "sovrn.com",
    "spotxchange.com",
    "taboola.com",
    "teads.tv",
    "trafficjunky.net",
    "tremorhub.com",
    "unityads.unity3d.com",
    "yieldmanager.com",
    "yieldmo.com",
    "zedo.com",
];

pub const TRACKER_DOMAINS: &[&str] = &[
    "adjust.com",
    "adobedtm.com",
    "agkn.com",
    "amplitude.com",
    "app-measurement.com",
    "appmetrica.yandex.ru",
    "appsflyer.com",
    "bluekai.com",
    "branch.io",
    "chartbeat.com",
    "clarity.ms",
    "clicktale.net",
    "comscore.com",
    "connect.facebook.net",
    "crazyegg.com",
    "demdex.net",
    "everesttech.net",
    "fullstory.com",
    "google-analytics.com",
    "googletagmanager.com",
    "heap.io",
    "hotjar.com",
    "hs-analytics.net",
    "hs-scripts.com",
    "hsforms.net",
    "kochava.com",
    "krxd.net",
    "mc.yandex.ru",
    "mixpanel.com",
    "mouseflow.com",
    "mparticle.com",
    "nr-data.net",
    "omtrdc.net",
    "optimizely.com",
    "parsely.com",
    "pingdom.net",
    "posthog.com",
    "quantserve.com",
    "rlcdn.com",
    "scorecardresearch.com",
    "segment.com",
    "segment.io",
    "statcounter.com",
    "tealiumiq.com",
    "top-fwz1.mail.ru",
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BlockKind {
    Ad,
    Tracker,
}

/// Coincidencia por etiqueta de dominio (`ads.ejemplo.com` coincide con `ejemplo.com`,
/// pero `notejemplo.com` no). Compara en ASCII sin asignar memoria.
pub fn matches_domain(host: &str, domain: &str) -> bool {
    let host = host.trim().trim_end_matches('.');
    let domain = domain.trim().trim_start_matches('.').trim_end_matches('.');
    if domain.is_empty() || host.is_empty() {
        return false;
    }
    let h = host.as_bytes();
    let d = domain.as_bytes();
    if h.len() == d.len() {
        h.eq_ignore_ascii_case(d)
    } else if h.len() > d.len() && h[h.len() - d.len() - 1] == b'.' {
        h[h.len() - d.len()..].eq_ignore_ascii_case(d)
    } else {
        false
    }
}

fn split_custom<'a>(raw: &'a str) -> impl Iterator<Item = &'a str> {
    raw.split(|c| c == ',' || c == '\n' || c == ';' || c == ' ')
        .map(|s| s.trim().trim_start_matches("*."))
        .filter(|s| !s.is_empty() && !s.contains('/') && s.contains('.'))
}

#[allow(dead_code)]
pub fn custom_domains(raw: &[String]) -> Vec<String> {
    raw.iter()
        .flat_map(|s| split_custom(s).map(|d| d.to_string()))
        .collect()
}

pub fn classify(
    host: &str,
    ad_block: bool,
    tracker_block: bool,
    extra: &[String],
    site_exceptions: &[String],
) -> Option<BlockKind> {
    if host.is_empty() {
        return None;
    }
    if site_exceptions.iter().any(|e| matches_domain(host, e)) {
        return None;
    }
    if ad_block {
        if AD_DOMAINS.iter().any(|d| matches_domain(host, d))
            || extra
                .iter()
                .any(|raw| split_custom(raw).any(|d| matches_domain(host, d)))
        {
            return Some(BlockKind::Ad);
        }
    }
    if tracker_block && TRACKER_DOMAINS.iter().any(|d| matches_domain(host, d)) {
        return Some(BlockKind::Tracker);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn suffix_matching_is_label_aware() {
        assert!(matches_domain("ads.doubleclick.net", "doubleclick.net"));
        assert!(matches_domain("doubleclick.net", "doubleclick.net"));
        assert!(matches_domain("ADS.DoubleClick.NET", "doubleclick.net"));
        assert!(!matches_domain("notdoubleclick.net", "doubleclick.net"));
        assert!(!matches_domain("doubleclick.net.evil.example", "doubleclick.net"));
        assert!(!matches_domain("", "doubleclick.net"));
        assert!(!matches_domain("example.com", ""));
    }

    #[test]
    fn classifies_ads_and_trackers() {
        assert_eq!(classify("securepubads.g.doubleclick.net", true, true, &[], &[]), Some(BlockKind::Ad));
        assert_eq!(classify("www.google-analytics.com", true, true, &[], &[]), Some(BlockKind::Tracker));
        assert_eq!(classify("example.com", true, true, &[], &[]), None);
        assert_eq!(classify("www.google-analytics.com", true, false, &[], &[]), None);
        assert_eq!(classify("ads.custom.example", true, true, &["custom.example".into()], &[]), Some(BlockKind::Ad));
        assert_eq!(classify("doubleclick.net", true, true, &[], &["doubleclick.net".into()]), None);
        assert_eq!(classify("stats.g.doubleclick.net", false, true, &[], &[]), None);
        assert_eq!(classify("pagead2.googlesyndication.com", true, false, &[], &[]), Some(BlockKind::Ad));
    }

    #[test]
    fn parses_custom_domains() {
        let v = custom_domains(&["*.ads.example, tracker.test\nfoo.io".into()]);
        assert_eq!(v, vec!["ads.example", "tracker.test", "foo.io"]);
    }

    #[test]
    fn lists_are_sorted_and_substantial() {
        assert!(AD_DOMAINS.len() >= 50, "{}", AD_DOMAINS.len());
        assert!(TRACKER_DOMAINS.len() >= 40, "{}", TRACKER_DOMAINS.len());
        let mut ad = AD_DOMAINS.to_vec();
        ad.sort_unstable();
        assert_eq!(ad, AD_DOMAINS.to_vec(), "AD_DOMAINS debe estar ordenada");
        let mut tr = TRACKER_DOMAINS.to_vec();
        tr.sort_unstable();
        assert_eq!(tr, TRACKER_DOMAINS.to_vec(), "TRACKER_DOMAINS debe estar ordenada");
        assert!(AD_DOMAINS.iter().all(|d| d.trim() == *d && d.contains('.') && *d == d.to_ascii_lowercase()));
        assert!(TRACKER_DOMAINS.iter().all(|d| d.trim() == *d && d.contains('.') && *d == d.to_ascii_lowercase()));
    }
}

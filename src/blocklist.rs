//! Small, transparent, offline-first block lists used by KAZE's Rust request filter.
//! They intentionally block only well-known advertising/tracking hosts, so pages keep
//! working; users can add more domains in Settings → Privacidad.

pub const AD_DOMAINS: &[&str] = &[
    "2mdn.net",
    "adform.net",
    "adkernel.com",
    "adnxs.com",
    "adroll.com",
    "adsrvr.org",
    "adservice.google.com",
    "adcolony.com",
    "amazon-adsystem.com",
    "applovin.com",
    "bidr.io",
    "bidswitch.net",
    "casalemedia.com",
    "contextweb.com",
    "criteo.com",
    "criteo.net",
    "districtm.io",
    "doubleclick.net",
    "googleadservices.com",
    "googlesyndication.com",
    "googletagservices.com",
    "gumgum.com",
    "indexww.com",
    "loopme.me",
    "media.net",
    "mgid.com",
    "moatads.com",
    "openx.net",
    "outbrain.com",
    "pubmatic.com",
    "revcontent.com",
    "rubiconproject.com",
    "serving-sys.com",
    "sharethrough.com",
    "smartadserver.com",
    "spotxchange.com",
    "taboola.com",
    "teads.tv",
    "tremorhub.com",
    "unityads.unity3d.com",
    "yieldmo.com",
    "zedo.com",
];

pub const TRACKER_DOMAINS: &[&str] = &[
    "adjust.com",
    "amplitude.com",
    "app-measurement.com",
    "appsflyer.com",
    "branch.io",
    "chartbeat.com",
    "clarity.ms",
    "comscore.com",
    "connect.facebook.net",
    "crazyegg.com",
    "fullstory.com",
    "google-analytics.com",
    "googletagmanager.com",
    "heap.io",
    "hotjar.com",
    "hs-scripts.com",
    "kochava.com",
    "mc.yandex.ru",
    "mixpanel.com",
    "mouseflow.com",
    "mparticle.com",
    "nr-data.net",
    "optimizely.com",
    "parsely.com",
    "pingdom.net",
    "posthog.com",
    "quantserve.com",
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

pub fn matches_domain(host: &str, domain: &str) -> bool {
    let host = host.trim().trim_end_matches('.').to_ascii_lowercase();
    let domain = domain.trim().trim_start_matches('.').trim_end_matches('.').to_ascii_lowercase();
    if domain.is_empty() {
        return false;
    }
    host == domain || (host.len() > domain.len() && host.ends_with(&format!(".{domain}")))
}

pub fn custom_domains(raw: &[String]) -> Vec<String> {
    raw.iter()
        .flat_map(|s| s.split(|c| c == ',' || c == '\n' || c == ';' || c == ' '))
        .map(|s| s.trim().trim_start_matches("*.").to_string())
        .filter(|s| !s.is_empty() && !s.contains('/') && s.contains('.'))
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
            || extra.iter().any(|d| matches_domain(host, d))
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
        assert!(!matches_domain("notdoubleclick.net", "doubleclick.net"));
        assert!(!matches_domain("doubleclick.net.evil.example", "doubleclick.net"));
    }

    #[test]
    fn classifies_ads_and_trackers() {
        assert_eq!(classify("securepubads.g.doubleclick.net", true, true, &[], &[]), Some(BlockKind::Ad));
        assert_eq!(classify("www.google-analytics.com", true, true, &[], &[]), Some(BlockKind::Tracker));
        assert_eq!(classify("example.com", true, true, &[], &[]), None);
        assert_eq!(classify("www.google-analytics.com", true, false, &[], &[]), None);
        assert_eq!(classify("ads.custom.example", true, true, &["custom.example".into()], &[]), Some(BlockKind::Ad));
        assert_eq!(classify("doubleclick.net", true, true, &[], &["doubleclick.net".into()]), None);
    }

    #[test]
    fn parses_custom_domains() {
        let v = custom_domains(&["*.ads.example, tracker.test\nfoo.io".into()]);
        assert_eq!(v, vec!["ads.example", "tracker.test", "foo.io"]);
    }
}

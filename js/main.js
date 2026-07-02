document.addEventListener('DOMContentLoaded', function() {

  // Header scroll effect
  const header = document.querySelector('.header');
  function handleScroll() {
    if (window.scrollY > 50) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  }
  window.addEventListener('scroll', handleScroll);
  handleScroll();

  // If page is not index (no .hero), always show scrolled header
  if (!document.querySelector('.hero')) {
    header.classList.add('scrolled');
  }

  // Mobile menu
  const hamburger = document.querySelector('.hamburger');
  const navLinks = document.querySelector('.nav-links');
  const navOverlay = document.querySelector('.nav-overlay');

  if (hamburger) {
    hamburger.addEventListener('click', function() {
      hamburger.classList.toggle('active');
      navLinks.classList.toggle('open');
      navOverlay.classList.toggle('show');
      document.body.style.overflow = navLinks.classList.contains('open') ? 'hidden' : '';
    });
  }
  if (navOverlay) {
    navOverlay.addEventListener('click', function() {
      hamburger.classList.remove('active');
      navLinks.classList.remove('open');
      navOverlay.classList.remove('show');
      document.body.style.overflow = '';
    });
  }

  // Scroll animations
  const fadeElements = document.querySelectorAll('.fade-in');
  const observer = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
  fadeElements.forEach(function(el) { observer.observe(el); });

  // Counter animation
  const counters = document.querySelectorAll('[data-count]');
  const counterObserver = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        const el = entry.target;
        const target = parseInt(el.getAttribute('data-count'));
        const suffix = el.getAttribute('data-suffix') || '';
        const duration = 2000;
        const start = 0;
        const startTime = performance.now();

        function updateCounter(currentTime) {
          const elapsed = currentTime - startTime;
          const progress = Math.min(elapsed / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          const current = Math.floor(eased * (target - start) + start);
          el.textContent = current + suffix;
          if (progress < 1) {
            requestAnimationFrame(updateCounter);
          } else {
            el.textContent = target + suffix;
          }
        }
        requestAnimationFrame(updateCounter);
        counterObserver.unobserve(el);
      }
    });
  }, { threshold: 0.5 });
  counters.forEach(function(el) { counterObserver.observe(el); });

  // Testimonial slider
  const track = document.querySelector('.testimonials-track');
  const slides = document.querySelectorAll('.testimonial-card');
  const prevBtn = document.querySelector('.slider-prev');
  const nextBtn = document.querySelector('.slider-next');
  const dots = document.querySelectorAll('.slider-dot');
  let currentSlide = 0;

  function goToSlide(index) {
    if (!track || slides.length === 0) return;
    currentSlide = index;
    track.style.transform = 'translateX(-' + (currentSlide * 100) + '%)';
    dots.forEach(function(dot, i) {
      dot.classList.toggle('active', i === currentSlide);
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', function() {
      goToSlide(currentSlide > 0 ? currentSlide - 1 : slides.length - 1);
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', function() {
      goToSlide(currentSlide < slides.length - 1 ? currentSlide + 1 : 0);
    });
  }
  dots.forEach(function(dot, i) {
    dot.addEventListener('click', function() { goToSlide(i); });
  });

  // Auto-play slider
  if (track && slides.length > 0) {
    setInterval(function() {
      goToSlide(currentSlide < slides.length - 1 ? currentSlide + 1 : 0);
    }, 5000);
  }

  // Portfolio filter
  const filterBtns = document.querySelectorAll('.filter-btn');
  const portfolioCards = document.querySelectorAll('.portfolio-card');

  filterBtns.forEach(function(btn) {
    btn.addEventListener('click', function() {
      filterBtns.forEach(function(b) { b.classList.remove('active'); });
      btn.classList.add('active');
      const filter = btn.getAttribute('data-filter');

      portfolioCards.forEach(function(card) {
        if (filter === 'all' || card.getAttribute('data-category') === filter) {
          card.style.display = '';
          setTimeout(function() { card.style.opacity = '1'; card.style.transform = 'translateY(0)'; }, 50);
        } else {
          card.style.opacity = '0';
          card.style.transform = 'translateY(20px)';
          setTimeout(function() { card.style.display = 'none'; }, 300);
        }
      });
    });
  });

  // FAQ accordion
  const faqItems = document.querySelectorAll('.faq-item');
  faqItems.forEach(function(item) {
    var question = item.querySelector('.faq-question');
    var answer = item.querySelector('.faq-answer');
    if (question && answer) {
      question.addEventListener('click', function() {
        var isOpen = item.classList.contains('open');
        faqItems.forEach(function(i) {
          i.classList.remove('open');
          var a = i.querySelector('.faq-answer');
          if (a) a.style.maxHeight = null;
        });
        if (!isOpen) {
          item.classList.add('open');
          answer.style.maxHeight = answer.scrollHeight + 'px';
        }
      });
    }
  });

  // Contact form validation
  var contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', function(e) {
      e.preventDefault();
      var valid = true;
      var groups = contactForm.querySelectorAll('.form-group[data-required]');

      groups.forEach(function(group) {
        var input = group.querySelector('input, select, textarea');
        group.classList.remove('error');
        if (input && !input.value.trim()) {
          group.classList.add('error');
          valid = false;
        }
        if (input && input.type === 'email' && input.value.trim()) {
          var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRe.test(input.value.trim())) {
            group.classList.add('error');
            valid = false;
          }
        }
      });

      var consent = document.getElementById('rgpdConsent');
      var consentGroup = consent ? consent.closest('.form-group') : null;
      if (consent && !consent.checked) {
        if (consentGroup) consentGroup.classList.add('error');
        valid = false;
      } else if (consentGroup) {
        consentGroup.classList.remove('error');
      }

      if (valid) {
        contactForm.style.display = 'none';
        var success = document.querySelector('.form-success');
        if (success) success.style.display = 'block';
      }
    });
  }

  // Cookie banner
  var cookieBanner = document.querySelector('.cookie-banner');
  if (cookieBanner && !localStorage.getItem('cookieConsent')) {
    setTimeout(function() { cookieBanner.classList.add('show'); }, 1000);
  }
  var acceptBtn = document.querySelector('.cookie-accept');
  var declineBtn = document.querySelector('.cookie-decline');
  if (acceptBtn) {
    acceptBtn.addEventListener('click', function() {
      localStorage.setItem('cookieConsent', 'accepted');
      cookieBanner.classList.remove('show');
    });
  }
  if (declineBtn) {
    declineBtn.addEventListener('click', function() {
      localStorage.setItem('cookieConsent', 'declined');
      cookieBanner.classList.remove('show');
    });
  }

  // Smooth scroll for anchor links
  document.querySelectorAll('a[href^="#"]').forEach(function(link) {
    link.addEventListener('click', function(e) {
      var target = document.querySelector(this.getAttribute('href'));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

});

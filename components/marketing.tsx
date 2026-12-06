import Image from "next/image";
import hero from "../public/hero.jpg";
import type { Plan } from "@/lib/types";
import { PlanGrid, JourneyButton } from "./plans";
export function Marketing({ plans }: { plans: Plan[] }) {
  return (
    <div id="landing">
      <section className="hero">
        <Image
          src={hero}
          alt="Cyclists riding together on a tree-lined road"
          fill
          priority
          sizes="(max-width: 1400px) 100vw, 1360px"
          className="hero-image"
          placeholder="blur"
        />
        <div className="hero-top">
          <span className="eyebrow light">
            ASHISH SHERPA · CYCLING COACHING
          </span>
          <span className="hero-note">
            A little direction.
            <br />A whole new distance.
          </span>
        </div>
        <div className="hero-copy">
          <h1>
            EVERY RIDE.
            <br />A STRONGER
            <br />
            <em>YOU.</em>
          </h1>
          <p>
            Big goals. Everyday rides. A plan that connects them.
            <br />
            Build your next chapter on the bike with Ashish Sherpa.
          </p>
          <div className="hero-actions">
            <a className="button white" href="#plans">
              Explore coaching
            </a>
            <a className="quiet-link" href="#approach">
              Find your starting point <span>↗</span>
            </a>
          </div>
        </div>
        <div className="hero-bottom">
          <span>
            BUILT AROUND YOU.
            <br />
            <strong>Not just your bike.</strong>
          </span>
          <div className="ride-card">
            <span className="tiny">THE ROAD AHEAD</span>
            <div className="ride-line">
              <span>YOUR GOAL</span>
              <svg viewBox="0 0 140 35" aria-hidden="true">
                <path d="M0 30 20 25 32 28 47 16 62 20 79 8 95 15 112 2 140 5" />
              </svg>
              <strong>Your next level</strong>
            </div>
            <div className="ride-track"></div>
            <small>Consistency meets possibility.</small>
          </div>
        </div>
        <span className="photo-caption">THE CLIMB IS PART OF THE JOURNEY</span>
      </section>
      <div className="disciplines">
        <span>ONE RIDER. YOUR AMBITION.</span>
        <span>Road cycling</span>
        <i>✳</i>
        <span>Endurance</span>
        <i>✳</i>
        <span>Your first event</span>
        <i>✳</i>
        <span>Your next personal best</span>
      </div>
      <section id="approach" className="section approach">
        <div>
          <span className="eyebrow">PURPOSE IN EVERY PEDAL STROKE</span>
          <h2>
            More than miles.
            <br />A way forward.
          </h2>
        </div>
        <div className="approach-content">
          <p className="intro">
            You bring the ambition. We build the direction. Coaching starts with
            understanding your goals, your experience, and the time you actually
            have.
          </p>
          <div className="steps">
            <article>
              <span>01 / CONNECT</span>
              <h3>Start with your story</h3>
              <p>
                Tell Ashish where you are now and where you want your riding to
                take you.
              </p>
            </article>
            <article>
              <span>02 / BUILD</span>
              <h3>Choose your support</h3>
              <p>
                Find a coaching package, request a place, and discuss the right
                fit together.
              </p>
            </article>
            <article>
              <span>03 / PROGRESS</span>
              <h3>Keep the conversation going</h3>
              <p>
                Use your rider space to ask questions and stay connected with
                your coach.
              </p>
            </article>
          </div>
        </div>
      </section>
      <section id="plans" className="section plans-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">YOUR GOALS. YOUR STARTING LINE.</span>
            <h2>Make your next move.</h2>
          </div>
          <p>
            Find the support that fits your ride.
            <br />
            Connect with Ashish before you commit.
          </p>
        </div>
        <p className="preview-note">
          Local preview · Sample packages and pricing for review. No payment is
          collected.
        </p>
        <PlanGrid plans={plans} />
      </section>
      <section id="coach" className="section coach-section">
        <div className="coach-art">
          <span className="eyebrow light">THE PERSON IN YOUR CORNER</span>
          <span className="monogram">
            AS<span>↗</span>
          </span>
          <span>
            YOUR AMBITION.
            <br />
            OUR SHARED JOURNEY.
          </span>
        </div>
        <div>
          <span className="eyebrow">MEET YOUR COACH</span>
          <h2>Ashish Sherpa.</h2>
          <p className="intro">Your next chapter starts with a conversation.</p>
          <p>
            Whether you’re building confidence on the road or working toward a
            specific event, share your goals with Ashish and explore what
            coaching could look like for you.
          </p>
          <p className="muted">
            Coach biography, qualifications, and a personal photograph will be
            added following Ashish’s review.
          </p>
          <JourneyButton>Connect with Ashish</JourneyButton>
        </div>
      </section>
      <section className="section faq-section">
        <div>
          <span className="eyebrow">BEFORE YOU CLIP IN</span>
          <h2>A few good questions.</h2>
        </div>
        <div>
          <details>
            <summary>Do I need to be an experienced cyclist?</summary>
            <p>
              You can start by sharing your current experience and goals. Ashish
              can help you decide which level of support fits.
            </p>
          </details>
          <details>
            <summary>What happens when I select a plan?</summary>
            <p>
              Create your rider account and send a plan request. Ashish reviews
              it and can discuss the details with you through your dashboard.
              Selecting a plan does not take a payment.
            </p>
          </details>
          <details>
            <summary>How do I contact my coach?</summary>
            <p>
              Your rider dashboard includes a private message thread with
              Ashish. Your conversation refreshes automatically while the page
              is open. Email notifications are not enabled in this local
              version.
            </p>
          </details>
          <details>
            <summary>Are these the final packages?</summary>
            <p>
              No. These are sample packages for customer review. Ashish can
              change prices, features, and availability from the coach
              workspace.
            </p>
          </details>
        </div>
      </section>
      <section className="closing">
        <span className="eyebrow light">THE NEXT RIDE STARTS HERE</span>
        <h2>Let’s see how far you can go.</h2>
        <JourneyButton className="button white">
          Start your journey
        </JourneyButton>
      </section>
    </div>
  );
}

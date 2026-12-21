import { useState } from "react";
import { randomCode } from "@/lib/room";
import { useSeo } from "@/lib/seo";
import CallToAction from "./landing/CallToAction";
import Faq from "./landing/Faq";
import Features from "./landing/Features";
import Footer from "./landing/Footer";
import Hero from "./landing/Hero";
import HowItWorks from "./landing/HowItWorks";
import Navbar from "./landing/Navbar";
import UseCases from "./landing/UseCases";

const LandingPage = () => {
  const [editorPath] = useState(() => `/${randomCode()}`);
  useSeo({ index: true });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar editorPath={editorPath} />
      <main>
        <Hero editorPath={editorPath} />
        <HowItWorks />
        <Features />
        <UseCases />
        <Faq />
        <CallToAction editorPath={editorPath} />
      </main>
      <Footer />
    </div>
  );
};

export default LandingPage;

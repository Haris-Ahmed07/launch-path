import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Github, Linkedin, Mail, Phone, Code, Briefcase } from 'lucide-react';



export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <>
    <footer className="lg:hidden border-t border-border bg-card">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2">
            <div className="flex items-center space-x-2 mb-4">
              <Code className="h-6 w-6 text-foreground" />
              <span className="text-xl font-bold text-foreground">
                Haris Ahmed
              </span>
            </div>
            <p className="text-muted-foreground hover:text-foreground text-sm">
              Full Stack Developer | AI Enthusiast | Problem Solver
            </p>
            <div className="mt-4 flex space-x-4">
            <a 
                href="https://www.haris-ahmed.vercel.app" 
                target="_blank" 
                rel="noopener noreferrer"
                className="rounded text-muted-foreground hover:text-foreground transition-colors duration-200"
                aria-label="Portfolio"
              >
                <Briefcase className="h-5 w-5" />
              </a>
              <a 
                href="https://github.com/Haris-Ahmed07" 
                target="_blank" 
                rel="noopener noreferrer"
                className="rounded text-muted-foreground hover:text-foreground transition-colors duration-200"
                aria-label="GitHub"
              >
                <Github className="h-5 w-5" />
              </a>
              <a 
                href="https://linkedin.com/in/Haris-Ahmed007" 
                target="_blank" 
                rel="noopener noreferrer"
                className="rounded text-muted-foreground hover:text-foreground transition-colors duration-200"
                aria-label="LinkedIn"
              >
                <Linkedin className="h-5 w-5" />
              </a>
              <a 
                href="mailto:haris.14787@gmail.com" 
                className="rounded text-muted-foreground hover:text-foreground transition-colors duration-200"
                aria-label="Email"
              >
                <Mail className="h-5 w-5" />
              </a>
            </div>
          </div>
          
          <div>
            <h3 className="text-sm font-semibold text-foreground tracking-wider uppercase">Contact</h3>
            <div className="mt-4 space-y-2">
              <div className="flex items-start">
                <Mail className="h-5 w-5 text-muted-foreground hover:text-foreground mr-3 mt-0.5 flex-shrink-0" />
                <a href="mailto:haris.14787@gmail.com" className="text-sm text-muted-foreground hover:text-foreground transition-colors duration-200">
                  haris.14787@gmail.com
                </a>
              </div>
              <div className="flex items-start">
                <Phone className="h-5 w-5 text-muted-foreground hover:text-foreground mr-3 mt-0.5 flex-shrink-0" />
                <a href="tel:+92 340 3568231" className="text-sm text-muted-foreground hover:text-foreground transition-colors duration-200">
                  +92 340 3568231
                </a>
              </div>
            </div>
          </div>
          
          <div>
            <h3 className="text-sm font-semibold text-foreground tracking-wider uppercase">Let's Connect</h3>
            <p className="mt-4 text-sm text-muted-foreground mb-4">
              Have a project in mind or want to discuss opportunities? I'd love to hear from you!
            </p>
            <div className="flex items-center space-x-4">
              <a href="https://mail.google.com/mail/?view=cm&fs=1&to=haris.14787@gmail.com" target="_blank" rel="noopener noreferrer" className='inline-flex items-center bg-brand text-brand-foreground hover:bg-brand/90 py-2 px-4 rounded-lg transition-colors duration-200'>
                <Mail className="h-5 w-5 mr-2" />
                Send a message
              </a>
            </div>
          </div>
        </div>
        
        <div className="mt-12 pt-8 border-t border-border flex flex-col md:flex-row justify-between items-center">
          <p className="text-sm text-muted-foreground text-center md:text-left">
            &copy; {currentYear} Haris Ahmed. All rights reserved.
          </p>
          <div className="mt-4 md:mt-0 flex space-x-6">
            <a href="#" className="text-sm text-muted-foreground hover:text-foreground transition-colors duration-200">
              Privacy Policy
            </a>
            <a href="#" className="text-sm text-muted-foreground hover:text-foreground transition-colors duration-200">
              Terms of Service
            </a>
          </div>
        </div>
      </div>
    </footer>
    <footer className="hidden h-12 items-center border-t border-border bg-card lg:flex">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6">
        <p className="text-sm text-muted-foreground">
          &copy; {currentYear} Haris Ahmed. All rights reserved.
        </p>
        <div className="flex items-center gap-1">
          {[
            { href: "https://www.haris-ahmed.vercel.app", label: "Portfolio", Icon: Briefcase, external: true },
            { href: "https://github.com/Haris-Ahmed07", label: "GitHub", Icon: Github, external: true },
            { href: "https://linkedin.com/in/Haris-Ahmed007", label: "LinkedIn", Icon: Linkedin, external: true },
            { href: "mailto:haris.14787@gmail.com", label: "Email haris.14787@gmail.com", Icon: Mail, external: false },
            { href: "tel:+92 340 3568231", label: "Call +92 340 3568231", Icon: Phone, external: false },
          ].map(({ href, label, Icon, external }) => (
            <a
              key={label}
              href={href}
              title={label}
              aria-label={label}
              {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors duration-200"
            >
              <Icon className="h-5 w-5" />
            </a>
          ))}
        </div>
      </div>
    </footer>
    </>
  );
}

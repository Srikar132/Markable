import { Link } from "react-router-dom";
import GoogleSignIn from "@/components/GoogleSignIn";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const SignInDialog = ({ open, onOpenChange, onCredential }: { open: boolean; onOpenChange: (open: boolean) => void; onCredential: (credential: string) => void }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-sm">
      <div className="space-y-4 p-6 text-center">
        <img src="/markable.svg" alt="" className="mx-auto h-10 w-10" />
        <div>
          <DialogTitle className="text-base">Sign in to Markable</DialogTitle>
          <DialogDescription className="mt-1.5">Keep sessions permanently and manage them from your dashboard. Guests never need to sign in.</DialogDescription>
        </div>
        <div className="flex justify-center">{open && <GoogleSignIn onCredential={onCredential} />}</div>
        <p className="text-xs text-muted-foreground">
          By signing in you agree to the{" "}
          <Link to="/terms" onClick={() => onOpenChange(false)} className="text-primary hover:underline">Terms</Link> and{" "}
          <Link to="/privacy" onClick={() => onOpenChange(false)} className="text-primary hover:underline">Privacy Policy</Link>.
        </p>
      </div>
    </DialogContent>
  </Dialog>
);

export default SignInDialog;

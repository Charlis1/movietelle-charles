import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { bookingError } from "../guest/booking-errors.js";
import {
  completeGuestCheckout,
  getCheckInContext,
  prepareIdUpload,
  submitRegistration,
} from "../guest/check-in-service.js";

export const guestCheckInRouter = Router();

guestCheckInRouter.get(
  "/check-in/:token",
  asyncRoute(async (req, res) => {
    const result = await getCheckInContext(String(req.params.token ?? ""));
    if (!result.ok) {
      return res
        .status(result.status)
        .json(bookingError(result.error.code, result.error.message));
    }
    return res.json(result.data);
  }),
);

guestCheckInRouter.post(
  "/check-in/:token/registration",
  asyncRoute(async (req, res) => {
    const result = await submitRegistration(
      String(req.params.token ?? ""),
      req.body,
    );
    if (!result.ok) {
      return res
        .status(result.status)
        .json(bookingError(result.error.code, result.error.message));
    }
    return res.status(201).json(result.data);
  }),
);

guestCheckInRouter.post(
  "/check-in/:token/id-upload",
  asyncRoute(async (req, res) => {
    const result = await prepareIdUpload(
      String(req.params.token ?? ""),
      req.body,
    );
    if (!result.ok) {
      return res
        .status(result.status)
        .json(bookingError(result.error.code, result.error.message));
    }
    return res.json(result.data);
  }),
);

guestCheckInRouter.post(
  "/check-in/:token/checkout",
  asyncRoute(async (req, res) => {
    const result = await completeGuestCheckout(
      String(req.params.token ?? ""),
      req.body,
    );
    if (!result.ok) {
      return res
        .status(result.status)
        .json(bookingError(result.error.code, result.error.message));
    }
    return res.json(result.data);
  }),
);
